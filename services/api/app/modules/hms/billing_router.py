import secrets
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.models.foundation import User
from app.models.hms import Invoice, InvoiceItem, Patient, Payment
from app.modules.hms.schemas import InvoiceCreate, PaymentCreate

router = APIRouter(prefix="/billing", tags=["Billing & Invoices"])


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _serialize_invoice(inv: Invoice) -> dict[str, object]:
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "patient_id": inv.patient_id,
        "status": inv.status,
        "subtotal": str(inv.subtotal),
        "tax_amount": str(inv.tax_amount),
        "total_amount": str(inv.total_amount),
        "paid_amount": str(inv.paid_amount),
        "created_at": inv.created_at.isoformat(),
        "items": [
            {
                "id": it.id,
                "service_type": it.service_type,
                "description": it.description,
                "quantity": it.quantity,
                "unit_price": str(it.unit_price),
                "line_total": str(it.line_total),
            }
            for it in inv.items
        ],
        "payments": [
            {
                "id": p.id,
                "amount": str(p.amount),
                "payment_method": p.payment_method,
                "reference_no": p.reference_no,
                "paid_at": p.paid_at.isoformat(),
            }
            for p in inv.payments
        ],
    }


@router.get("/invoices")
async def list_invoices(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    roles = {r.name for r in user.roles}
    if not (roles & {"admin", "receptionist", "patient"}):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Billing access denied."},
        )

    stmt = select(Invoice).where(Invoice.hospital_id == user.hospital_id)
    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
        if patient is None:
            return []
        stmt = stmt.where(Invoice.patient_id == patient.id)

    rows = (await db.execute(stmt.order_by(desc(Invoice.created_at)))).scalars().all()
    return [_serialize_invoice(inv) for inv in rows]


@router.post("/invoices", status_code=status.HTTP_201_CREATED)
async def create_invoice(
    payload: InvoiceCreate,
    user: User = Depends(require_roles("admin", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    patient = (
        await db.execute(
            select(Patient).where(
                Patient.id == payload.patient_id,
                Patient.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )

    items: list[InvoiceItem] = []
    subtotal = Decimal("0.00")
    for raw_item in payload.items:
        line_total = _quantize(raw_item.unit_price * raw_item.quantity)
        subtotal += line_total
        items.append(
            InvoiceItem(
                service_type=raw_item.service_type.strip(),
                description=raw_item.description.strip(),
                quantity=raw_item.quantity,
                unit_price=_quantize(raw_item.unit_price),
                line_total=line_total,
            )
        )

    tax_amount = _quantize(subtotal * (payload.tax_rate_percent / Decimal("100")))
    total_amount = _quantize(subtotal + tax_amount)
    inv_number = f"INV-{secrets.randbelow(900000) + 100000}"

    invoice = Invoice(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        invoice_number=inv_number,
        status="issued",
        subtotal=_quantize(subtotal),
        tax_amount=tax_amount,
        total_amount=total_amount,
        paid_amount=Decimal("0.00"),
        items=items,
    )
    db.add(invoice)
    await db.commit()
    await db.refresh(invoice)
    return _serialize_invoice(invoice)


@router.post("/invoices/{invoice_id}/payments", status_code=status.HTTP_201_CREATED)
async def record_payment(
    invoice_id: str,
    payload: PaymentCreate,
    user: User = Depends(require_roles("admin", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    invoice = (
        await db.execute(
            select(Invoice).where(
                Invoice.id == invoice_id,
                Invoice.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "INVOICE_NOT_FOUND", "message": "Invoice not found."},
        )

    amount = _quantize(payload.amount)
    remaining = _quantize(invoice.total_amount - invoice.paid_amount)
    if amount > remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "OVERPAYMENT", "message": "Payment exceeds remaining balance."},
        )

    payment = Payment(
        invoice_id=invoice.id,
        amount=amount,
        payment_method=payload.payment_method,
        reference_no=payload.reference_no,
        recorded_by=user.id,
    )
    db.add(payment)
    invoice.paid_amount = _quantize(invoice.paid_amount + amount)
    invoice.status = "paid" if invoice.paid_amount >= invoice.total_amount else "partial"
    await db.commit()
    await db.refresh(invoice)
    return _serialize_invoice(invoice)
