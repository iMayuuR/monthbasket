import 'dart:convert';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:monthbasket/core/catalog.dart';
import 'package:monthbasket/data/changes.dart';
import 'package:monthbasket/data/models.dart';

ListItem entry(int id, [Json fields = const {}]) => ListItem({'id': id, 'name': 'Item $id', 'quantity': '1 kg', 'checked': false, ...fields});
/// With sorted keys and entries, because their order does not matter.
Object? sorted(Object? value) => switch (value) {
      Map() => {for (final key in value.keys.cast<String>().toList()..sort()) key: sorted(value[key])},
      List() => value.map(sorted).toList()..sort((a, b) => jsonEncode(a).compareTo(jsonEncode(b))),
      _ => value,
    };
String show(FamilyData data) => jsonEncode(sorted({
      for (final MapEntry(:key, :value) in data.months.entries) key: value.toJson(),
      'prices': data.prices, 'catalog': data.catalog.map((id, item) => MapEntry(id, item.toJson())), 'bills': data.bills.map((id, bill) => MapEntry(id, bill.json)),
    }));

void main() {
  final start = FamilyData(months: {'2027-01': MonthList(items: [entry(1), entry(2, {'web': 'keeps'})], budget: 100)}, prices: const {'1': 40});

  test('an entry is added, changed, cleared and removed', () {
    var data = applyChanges(start, monthChange('2027-01', items: addedItem(entry(3))));
    data = applyChanges(data, monthChange('2027-01', items: changedItem(data.months['2027-01']!.items[1], {'quantity': '2 kg', 'price': 50})));
    data = applyChanges(data, monthChange('2027-01', items: changedItem(data.months['2027-01']!.items[1], {'price': null})));
    data = applyChanges(data, monthChange('2027-01', items: removedItem(entry(1)), budget: null));
    final list = data.months['2027-01']!;
    expect(list.items.map((item) => (item.id, item.quantity, item.price, item.json['web'])), [(2, '2 kg', null, 'keeps'), (3, '1 kg', null, null)]);
    expect(list.budget, isNull);
  });

  test('a change brings back an entry that someone else removed', () {
    final change = monthChange('2027-01', items: changedItem(entry(9), {'checked': true}));
    expect(applyChanges(const FamilyData(), change).months['2027-01']!.items.single.checked, isTrue);
  });

  test('changes one by one and all at once give the same list', () {
    final random = Random(7);
    for (var round = 0; round < 300; round++) {
      var (data, all) = (start, <String, Object?>{});
      final gone = <ListItem>[];
      for (var step = 0; step < 15; step++) {
        final items = data.months['2027-01']?.items ?? [];
        final item = items.isEmpty ? entry(50 + step) : items[random.nextInt(items.length)];
        final change = switch (random.nextInt(8)) {
          0 => monthChange('2027-01', items: addedItem(entry(100 + step))),
          1 => monthChange('2027-01', items: changedItem(item, {'quantity': '$step kg'})),
          2 => monthChange('2027-01', items: changedItem(item, {'checked': step.isEven, 'note': step.isOdd ? 'x' : null})),
          3 => monthChange('2027-01', items: removedItem((gone..add(item)).last)),
          4 when gone.isNotEmpty => monthChange('2027-01', items: restoredItem(gone.removeLast()), budget: step),
          5 => {'prices': {'$step': step, '1': null}},
          6 => {'catalog': {'77': CatalogItem(id: 77, localName: 'अ', englishName: 'A$step', category: 'Other').toJson()}},
          _ => {'bills': {'b${step % 3}': step.isOdd ? null : {'id': 'b', 'total': step}}},
        };
        data = applyChanges(data, change);
        all = mergeChanges(all, jsonDecode(jsonEncode(change)) as Json);
      }
      expect(show(applyChanges(start, all)), show(data), reason: 'round $round');
    }
  });
}
