"""The price list. The same numbers stand in frontend/src/pages/Landing.tsx and
frontend/src/legal-texts/leistungsbeschreibung-und-preise.md: change them together.
All amounts are net, in cents, per month.
"""
from datetime import date

SEAT_CENTS = 390
VOLUME_SEAT_CENTS = 320
VOLUME_FROM = 25   # the 25th employee and every further one costs the lower price
MIN_SEATS = 5
VAT_PERCENT = 19

TRIAL_DAYS = 30

INTRO_PERCENT = 50
INTRO_MONTHS = 12
INTRO_ORDER_UNTIL = date(2027, 12, 31)


def monthly_cents(seats: int, intro: bool = False) -> int:
    seats = max(seats, MIN_SEATS)
    volume = max(0, seats - VOLUME_FROM + 1)
    total = (seats - volume) * SEAT_CENTS + volume * VOLUME_SEAT_CENTS
    return total * (100 - INTRO_PERCENT) // 100 if intro else total
