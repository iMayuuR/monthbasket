import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:monthbasket/core/catalog.dart';
import 'package:monthbasket/data/app.dart';
import 'package:monthbasket/data/models.dart';
import 'package:monthbasket/data/store.dart';
import 'package:monthbasket/ui/app.dart';

/// Renders real screens with the real letters and pictures, for looking at them without a phone.

/// Scripts that the app leaves to the phone need one of its fonts here. It takes the place of the one for Odia.
const _phoneFont = String.fromEnvironment('PHONE_FONT');

bool _fonts = false;

Future<void> loadFonts() async {
  if (_fonts) return;
  _fonts = true;
  final manifest = jsonDecode(await rootBundle.loadString('FontManifest.json')) as List;
  for (final family in manifest.cast<Map<String, Object?>>()) {
    final loader = FontLoader(family['family']! as String);
    if (_phoneFont.isNotEmpty && family['family'] == 'AnekOdia') {
      loader.addFont(Future.value(ByteData.sublistView(File(_phoneFont).readAsBytesSync())));
      await loader.load();
      continue;
    }
    for (final font in (family['fonts']! as List).cast<Map<String, Object?>>()) {
      loader.addFont(rootBundle.load(font['asset']! as String));
    }
    await loader.load();
  }
}

const family = {'id': 'fam', 'name': 'Patil family', 'code': 'K7PQ42MX', 'store': 'JioMart', 'pincode': '401404', 'currency': 'INR', 'plan': 'free'};
const members = [
  {'id': 'u1', 'name': 'Sunita', 'avatar': 2, 'owner': true, 'guest': true},
  {'id': 'u2', 'name': 'Rohan', 'avatar': 1, 'owner': false, 'guest': true},
  {'id': 'u3', 'name': 'Asha', 'avatar': 4, 'owner': false, 'guest': true},
];

int _id = 1000;

Json entry(num id, String quantity, {bool checked = false, String by = 'u1', String? note, bool missing = false, num? entryId}) {
  final item = baseItem(id)!;
  return {
    'id': entryId ?? _id++, 'catalogItemId': id, 'marathiName': item.localName, 'name': item.englishName, 'category': item.category, //
    'quantity': quantity, 'checked': checked, 'addedAt': '2027-01-01T10:00:${(_id % 60).toString().padLeft(2, '0')}.000Z', 'addedBy': by, 'note': ?note, if (missing) 'missing': true,
  };
}

final january = [
  entry(1, '5 kg', note: 'Kolam'), entry(900027, '10 kg'), entry(12, '1 kg', by: 'u3'), entry(2, '2 kg'), entry(3, '1 kg'), entry(900036, '500 gm', by: 'u3'), //
  entry(900008, '4 kg'), entry(17, '1 kg'), entry(20, '500 gm'), entry(900009, '200 gm'), entry(31, '5 litre', note: 'Fortune'), entry(21, '1 litre'), //
  entry(28, '15 litre'), entry(900051, '400 gm'), entry(14, '500 gm', by: 'u2'), entry(32, '4 packets', by: 'u3'), entry(900062, '3 kg'), entry(900064, '2 kg'), //
  entry(900121, '250 gm'), entry(900138, '1 dozen', by: 'u3'), entry(26, '4 pieces'), entry(900018, '2 pieces'), entry(900021, '2 kg'), entry(25, '3 pieces', by: 'u2'),
];

Json savedFamily({List<Json>? items, num? budget, Map<String, Object?> extraMonths = const {}, Json bills = const {}, Json prices = const {}, Json keys = const {}}) => {
      'me': 'u1',
      'login': {'email': 'x@guest.invalid', 'password': 'x'},
      'known': {
        'family': family, 'members': members, 'keys': keys, 'free_ai': 0, //
        'months': {'2027-01': {'version': '1', 'items': items ?? january, 'budget': budget}, ...extraMonths},
        'prices': {'version': '1', 'value': prices}, 'catalog': {'version': '1', 'value': <String, Object?>{}}, 'bills': {'version': '1', 'value': bills},
      },
    };

Json prefs({String role = 'maker', String theme = 'dark', String language = 'en', String? second}) => {
      'prefs': {'role': role.isEmpty ? null : role, 'theme': theme, 'language': language, 'second': ?second},
    };

const out = String.fromEnvironment('SHOTS', defaultValue: '/tmp/mb/shots');

Future<ProviderContainer> openApp(WidgetTester tester, Json saved, {Size size = const Size(392, 850), double scale = 2, double text = 1, int rounds = 6}) async {
  now = () => DateTime(2027, 1, 2, 9);
  tester.view
    ..devicePixelRatio = scale
    ..physicalSize = size * scale
    ..viewPadding = FakeViewPadding(top: 34 * scale, bottom: 20 * scale)
    ..padding = FakeViewPadding(top: 34 * scale, bottom: 20 * scale);
  tester.platformDispatcher.textScaleFactorTestValue = text;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final container = ProviderContainer(overrides: [storeProvider.overrideWithValue(Store.inMemory(saved))]);
  addTearDown(container.dispose);
  debugDisableShadows = false;
  addTearDown(() => debugDisableShadows = true);
  await tester.runAsync(loadFonts);
  await tester.pumpWidget(RepaintBoundary(key: const ValueKey('shot'), child: UncontrolledProviderScope(container: container, child: const MonthBasket(links: false))));
  await settle(tester, rounds);
  return container;
}

/// Pictures load outside the fake clock of a test, so real time has to pass too.
Future<void> settle(WidgetTester tester, [int rounds = 6]) async {
  for (var i = 0; i < rounds; i++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 60)));
    await tester.pump(const Duration(milliseconds: 350));
  }
}

Future<void> shoot(WidgetTester tester, String name) async {
  final boundary = tester.renderObject<RenderRepaintBoundary>(find.byKey(const ValueKey('shot')));
  await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: tester.view.devicePixelRatio);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final file = File('$out/$name.png')..createSync(recursive: true);
    file.writeAsBytesSync(bytes!.buffer.asUint8List());
    image.dispose();
  });
}
