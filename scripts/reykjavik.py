# Dates of play https://en.wikipedia.org/wiki/World_Chess_Championship_1972
def enrich(db):
    dates = "07-11 - 07-16 07-18 07-20 07-23 07-25 07-27 08-01 08-03 08-06 08-08 08-10 08-15 08-17 08-20 08-22 08-24 08-27 08-29 08-31"
    for number, day in enumerate(dates.split(), 1):
        if day != "-":
            db.execute(
                """UPDATE games SET day=? WHERE day='1972' AND event='World Championship 28th'
                AND round=? AND w IN ('Spassky','Fischer') AND b IN ('Spassky','Fischer')""",
                ("1972-" + day, str(number)),
            )
