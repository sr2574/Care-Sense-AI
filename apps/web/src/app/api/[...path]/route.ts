import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function getTargetUrl(req: NextRequest, pathSegments: string[]): string {
  const apiBase = (process.env.API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
  const targetPath = pathSegments.join("/");
  const search = req.nextUrl.search;
  return `${apiBase}/api/${targetPath}${search}`;
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const targetUrl = getTargetUrl(req, path);

  const forwardHeaders = new Headers();
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== "host" && lower !== "connection" && lower !== "content-length") {
      forwardHeaders.set(key, value);
    }
  });

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body,
      redirect: "manual",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Backend API unreachable.";
    return NextResponse.json(
      { error: { code: "UPSTREAM_UNREACHABLE", message } },
      { status: 502 }
    );
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== "transfer-encoding" && lower !== "content-encoding" && lower !== "connection") {
      responseHeaders.set(key, value);
    }
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
