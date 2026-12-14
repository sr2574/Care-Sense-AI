from adapters.base import UnconfiguredModelAdapter


def test_unconfigured_adapter_reports_blocked_honestly() -> None:
    adapter = UnconfiguredModelAdapter()
    health = adapter.health_check()
    assert health.ready is False
    assert health.status == "blocked_missing_artifact"
