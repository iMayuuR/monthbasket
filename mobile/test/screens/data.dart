import 'package:monthbasket/data/models.dart';

import 'harness.dart';

Json line(num itemId, String name, String quantity, num amount, String key, num estimated) =>
    {'id': '$itemId-$name', 'name': name, 'quantity': quantity, 'amount': amount, 'itemId': itemId, 'itemKey': key, 'estimated': estimated};

Json month(List<Json> items, {num? budget}) => {'version': '1', 'items': items, 'budget': budget};

/// Four months of a family that scans its bills.
final earlier = <String, Object?>{
  '2026-10': month([entry(1, '5 kg', checked: true, entryId: 1), entry(900008, '4 kg', checked: true, entryId: 2), entry(31, '5 litre', checked: true, entryId: 3)]),
  '2026-11': month([entry(1, '10 kg', checked: true, entryId: 11), entry(900008, '4 kg', checked: true, entryId: 12), entry(31, '5 litre', checked: true, entryId: 13), entry(2, '2 kg', checked: true, entryId: 14)]),
  '2026-12': month([entry(1, '10 kg', checked: true, entryId: 21), entry(900008, '4 kg', checked: true, entryId: 22), entry(31, '5 litre', checked: true, entryId: 23), entry(2, '2 kg', checked: true, entryId: 24), entry(21, '1 litre', checked: true, entryId: 25)]),
};

final bills = <String, Object?>{
  'b1': {
    'id': 'b1', 'monthKey': '2026-10', 'store': 'DMart', 'date': '2026-10-03', 'total': 1385, //
    'lines': [line(1, 'KOLAM RICE 5KG', '5 kg', 340, 'rice', 350), line(2, 'SUGAR LOOSE', '4 kg', 176, 'sugar', 180), line(3, 'FORTUNE SUNFLOWER 5L', '5 litre', 760, 'oil', 790)],
  },
  'b2': {
    'id': 'b2', 'monthKey': '2026-11', 'store': 'Reliance Smart', 'date': '2026-11-05', 'total': 2214, //
    'lines': [line(11, 'KOLAM RICE 10KG', '10 kg', 690, 'rice', 680), line(12, 'SUGAR M30', '4 kg', 180, 'sugar', 176), line(13, 'FORTUNE SUNFLOWER 5L', '5 litre', 790, 'oil', 760), line(14, 'TOOR DAL 1KG', '2 x 1 kg', 338, 'toor-dal', 314)],
  },
  'b3': {
    'id': 'b3', 'monthKey': '2026-12', 'store': 'Reliance Smart', 'date': '2026-12-04', 'total': 2860, //
    'lines': [
      line(21, 'KOLAM RICE 10KG', '10 kg', 720, 'rice', 690), line(22, 'SUGAR M30', '4 kg', 172, 'sugar', 180), line(23, 'FORTUNE SUNFLOWER 5L', '5 litre', 845, 'oil', 790), //
      line(24, 'TOOR DAL 1KG', '2 x 1 kg', 310, 'toor-dal', 338), line(25, 'AMUL GHEE 1L', '1 litre', 630, 'ghee', 650),
    ],
  },
};

final shoppingList = [
  for (final (i, item) in january.indexed) {...item, 'checked': i < 7 || i == 12, if (i == 13) 'missing': true},
];
