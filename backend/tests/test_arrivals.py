from datetime import date, datetime, timezone
from app.services.arrival_service import Service, describe_past, next_arrivals, KHI

ALWAYS = lambda d: True
def utc(*a): return datetime(*a, tzinfo=timezone.utc)

def test_karachi_timezone_frequency():  # 10:07 PKT = 05:07 UTC; 10:00 dep + 10 min offset = 10:10
    a = next_arrivals(Service(ALWAYS, 10, first=360, last=1410, headway=15), utc(2026, 11, 28, 5, 7))[0]
    assert a.source == "frequency" and a.minutes == 3 and a.at.tzinfo is not None
    assert a.at.astimezone(KHI).hour == 10

def test_midnight_crossover():  # 23:45 departure + 30 min = 00:15 next day; now 23:55 PKT
    a = next_arrivals(Service(ALWAYS, 30, first=1425, last=1425, headway=15), utc(2026, 11, 28, 18, 55))[0]
    assert a.minutes == 20 and a.at.astimezone(KHI).date() == date(2026, 11, 29)

def test_service_calendar_sunday_only():  # 2026-11-28 is a Saturday
    a = next_arrivals(Service(lambda d: d.weekday() == 6, 0, first=360, last=360, headway=15), utc(2026, 11, 28, 5, 7))[0]
    assert a.at.astimezone(KHI).date() == date(2026, 11, 29)

def test_next_scheduled_timetable():
    s = Service(ALWAYS, departures=[600, 612, 630])  # 10:00, 10:12, 10:30 PKT
    a = next_arrivals(s, utc(2026, 11, 28, 5, 5))    # 10:05 PKT
    assert [x.minutes for x in a] == [7, 25, 1435]
    assert a[0].source == "timetable"

def test_missing_timetable_and_frequency():
    assert next_arrivals(None, utc(2026, 11, 28, 5, 0))[0].source == "unavailable"
    assert next_arrivals(Service(ALWAYS), utc(2026, 11, 28, 5, 0))[0].source == "unavailable"

def test_past_arrival_not_confirmed():
    assert "not confirmed" in describe_past(5)
