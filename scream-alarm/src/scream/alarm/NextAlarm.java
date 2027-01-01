package scream.alarm;

import java.time.LocalTime;
import java.time.ZonedDateTime;

class NextAlarm {
    static ZonedDateTime after(ZonedDateTime now) {
        ZonedDateTime today = now.with(LocalTime.of(7, 0));
        return today.isAfter(now) ? today : today.plusDays(1);
    }

    /** Self-check, run by build.sh. */
    public static void main(String[] args) {
        check("2027-01-01T06:59:59+01:00[Europe/Ljubljana]", "2027-01-01T07:00+01:00[Europe/Ljubljana]");
        check("2027-01-01T07:00:00+01:00[Europe/Ljubljana]", "2027-01-02T07:00+01:00[Europe/Ljubljana]");
        check("2027-12-31T23:00:00+01:00[Europe/Ljubljana]", "2028-01-01T07:00+01:00[Europe/Ljubljana]");
        // Night the clocks go forward: still 7:00 on the wall.
        check("2027-03-27T22:00:00+01:00[Europe/Ljubljana]", "2027-03-28T07:00+02:00[Europe/Ljubljana]");
    }

    private static void check(String now, String expected) {
        String got = after(ZonedDateTime.parse(now)).toString();
        if (!got.equals(expected)) throw new AssertionError(now + " -> " + got + ", expected " + expected);
    }
}
