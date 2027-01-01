import '../core/months.dart';
import '../core/price_book.dart';
import '../core/quantity.dart';
import 'models.dart';

/// A bill as it was read, before someone has checked it.
typedef ScannedBill = ({String store, String date, num total, List<BillLine> lines});

num _positive(Object? value) => value is num && value.isFinite && value > 0 ? value : 0;

/// Turns the AI's answer into bill lines, trusting nothing about its shape. It works like the web app's
/// services/bill-scan.ts.
ScannedBill readBill(Json answer, List<ListItem> items) {
  final lines = <BillLine>[];
  for (final raw in (answer['lines'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) {
    final name = raw['name'] is String ? (raw['name'] as String).trim() : '';
    final amount = _positive(raw['amount']);
    if (name.isEmpty || amount == 0) continue;
    final packs = _positive(raw['packs']) == 0 ? 1 : _positive(raw['packs']);
    final printed = raw['size'] is String ? (raw['size'] as String).trim() : '';
    final size = (readQuantity(printed)?.unit ?? PriceUnit.piece) != PriceUnit.piece ? printed : packSizeFromName(name) ?? '';
    final number = raw['listNumber'];
    final item = number is num && number >= 1 && number <= items.length
        ? items[number.toInt() - 1]
        : items.where((item) => item.key == priceKey(englishName: name)).firstOrNull;
    lines.add(BillLine.of(name: name, quantity: size.isEmpty ? plainNumber(packs) : packsOf(packs, size), amount: amount, item: item));
  }
  if (answer['isBill'] == false || lines.isEmpty) throw const AppError('not_a_bill');
  final total = _positive(answer['total']);
  return (
    store: answer['store'] is String ? (answer['store']! as String).trim() : '',
    date: _validDate(answer['date']),
    total: total > 0 ? total : lines.fold<num>(0, (sum, line) => sum + line.amount),
    lines: lines,
  );
}

String _validDate(Object? value) {
  final today = dayKey(now());
  if (value is! String || !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) return today;
  final date = DateTime.tryParse(value);
  // "2027-02-31" parses as another day.
  return date != null && dayKey(date) == value && value.compareTo(today) <= 0 ? value : today;
}
