import 'package:flutter_test/flutter_test.dart';
import 'package:monthbasket/core/catalog.dart';
import 'package:monthbasket/core/catalog_data.dart';
import 'package:monthbasket/core/months.dart';
import 'package:monthbasket/core/price_book.dart';
import 'package:monthbasket/core/quantity.dart';
import 'package:monthbasket/core/search.dart';

void main() {
  group('search', () {
    final index = SearchIndex([
      for (final item in baseItems)
        (item.englishName, [item.localName, item.englishName, ...aliasesFor(CatalogItem.base(item).key)]),
      ('Rice, Tamil', ['அரிசி']), ('Onion, Bengali', ['পেঁয়াজ']), ('Chickpeas, Urdu', ['چنا']), //
    ]);
    String first(String query) => index.find(query).first.$1;

    test('understands other scripts and spellings', () {
      for (final (query, item) in [
        ('तांदूळ', 'Rice'), ('tandul', 'Rice'), ('chawal', 'Rice'), ('chaaval', 'Rice'), ('sakhar', 'Sugar'), ('cheeni', 'Sugar'),
        ('jeera', 'Cumin Seeds'), ('jira', 'Cumin Seeds'), ('haldi', 'Turmeric Powder'), ('bhindi', 'Okra'), ('batata', 'Potato'),
        ('kaanda', 'Onion'), ('shengdane', 'Peanuts'), ('toor', 'Toor Dal'), ('arisi', 'Rice, Tamil'), ('peyaj', 'Onion, Bengali'),
        ('चीनी', 'Sugar'), ('गेहूं', 'Wheat'), ('doodh', 'Milk'), ('paneer', 'Paneer'), ('elaichi', 'Cardamom'),
      ]) {
        expect(first(query), item, reason: query);
      }
    });
    test('forgives a slip', () {
      for (final (query, item) in [('tomoto', 'Tomato'), ('suagr', 'Sugar'), ('potatos', 'Potato'), ('turmerik', 'Turmeric Powder'), ('biscit', 'Biscuits')]) {
        expect(first(query), item, reason: query);
      }
    });
    test('finds nothing in nonsense', () => expect(index.find('xqzwv'), isEmpty));
    test('the whole name beats a longer one', () {
      expect(first('oil'), 'Cooking Oil');
      expect(first('milk'), 'Milk');
      expect(first('tea'), 'Tea Powder');
    });
  });

  test('several items in one go', () {
    List<(String, String)> read(String text) => [for (final item in readItems(text)) (item.name, item.quantity)];
    expect(read('2 kilo tandul, 1 litre tel, sabun 4'), [('tandul', '2 kg'), ('tel', '1 litre'), ('sabun', '4 pieces')]);
    expect(read('do kilo aloo ek litre tel'), [('aloo', '2 kg'), ('tel', '1 litre')]);
    expect(read('दो किलो आलू और आधा किलो प्याज'), [('आलू', '2 kg'), ('प्याज', '500 gm')]);
    expect(read('rice 5 kg oil 1 litre salt'), [('rice', '5 kg'), ('oil', '1 litre'), ('salt', '')]);
    expect(read('साखर २ किलो\nमैदा अर्धा\nहिंग'), [('साखर', '2 kg'), ('मैदा', '500 gm'), ('हिंग', '')]);
    expect(read('bananas 1 dozen and maggi 3 packets'), [('bananas', '1 dozen'), ('maggi', '3 packets')]);
    expect(read('இரண்டு கிலோ அரிசி'), [('அரிசி', '2 kg')]);
    expect(read('1,500 gm sugar'), [('sugar', '1.5 kg')]);
    expect(read('coconut oil'), [('coconut oil', '')]);
    expect(read('  '), isEmpty);
  });

  test('stepping an amount', () {
    String? up(String text) => stepQuantity(text, 1);
    String? down(String text) => stepQuantity(text, -1);
    expect([up('500 gm'), up('1 kg'), up('750 gm'), up('10 kg'), up('60 kg')], ['750 gm', '1.5 kg', '1 kg', '15 kg', '70 kg']);
    expect([down('1 kg'), down('50 gm'), down('500 ml'), down('1.5 litre')], ['750 gm', null, '250 ml', '1 litre']);
    expect([up('1 packet'), down('2 packets'), down('1 packet'), up('2 pieces'), up('1 गोण')], ['2 packets', '1 packet', null, '3 pieces', '2 गोण']);
    expect([up('1 dozen'), down('2 x 500 gm'), up('2 x 500 gm'), up('3'), up('1 bottle')], ['2 dozen', '500 gm', '3 x 500 gm', '4 pieces', '2 bottles']);
  });

  test('showing an amount in another language', () {
    String show(String text) => showQuantity(text, (unit, amount) => '<${unit.name}>');
    expect(['500 gm', '1 litre', '2 packets', '2 x 500 g', '1 गोण', '२ किलो'].map(show),
        ['500 <g>', '1 <litre>', '2 <packet>', '2 × 500 <g>', '1 <sack>', '2 <kg>']);
    expect(['4', 'थोडे', '1 kg 500 gm', ''].map(show), ['4', 'थोडे', '1 kg 500 gm', '']);
  });

  test('the next list opens on the 16th', () {
    expect(listMonth(DateTime(2026, 12, 15)), '2026-12');
    expect(listMonth(DateTime(2026, 12, 16)), '2027-01');
    expect(listMonth(DateTime(2027, 1, 31)), '2027-02');
    expect(nextMonth('2027-01', -2), '2026-11');
  });

  test('a family\'s own catalog', () {
    CatalogItem own(num id, String local, String english, {bool hidden = false}) =>
        CatalogItem(id: id, localName: local, englishName: english, category: 'Other', hidden: hidden);
    final items = applyOverlay({
      '1': baseItem(1)!.copyWith(quantity: '10 kg'), '2': baseItem(2)!.copyWith(hidden: true), //
      '77': own(77, 'कांदा', 'Onion'), '78': own(78, 'गुप्त', 'Secret', hidden: true),
    });
    expect(items.firstWhere((item) => item.id == 1).quantity, '10 kg');
    expect(items.where((item) => item.id == 2 || item.id == 78), isEmpty);
    expect(items.where((item) => item.englishName == 'Onion').map((item) => item.id), [77]);
    expect(usualQuantity(baseItem(1)!, []), '5 kg');
    expect(usualQuantity(baseItem(1)!, ['1 गोण']), '1 गोण');
    expect(quantityOptions(baseItem(2)!, ['4 kg']).take(2), ['4 kg', '1 kg']);
  });
}
