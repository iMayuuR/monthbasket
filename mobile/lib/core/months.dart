/// Months are written as "2027-01".
library;

String _two(int value) => value.toString().padLeft(2, '0');

String monthKey(DateTime date) => '${date.year}-${_two(date.month)}';

/// "2027-01-31"
String dayKey(DateTime date) => '${monthKey(date)}-${_two(date.day)}';

DateTime monthDate(String key) {
  final [year, month] = key.split('-').map(int.parse).toList();
  return DateTime(year, month);
}

String nextMonth(String key, [int months = 1]) {
  final date = monthDate(key);
  return monthKey(DateTime(date.year, date.month + months));
}

/// From this day of the month, the family starts writing the next month's list.
const nextListFromDay = 16;

/// The month whose list is being written on this date.
String listMonth(DateTime date) => date.day >= nextListFromDay ? nextMonth(monthKey(date)) : monthKey(date);
