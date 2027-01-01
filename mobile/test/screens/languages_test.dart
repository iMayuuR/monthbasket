import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:monthbasket/l10n/languages.dart';

import 'data.dart';
import 'harness.dart';

/// Opens the main screens in every language on a small phone and looks for words that do not fit.
/// With --dart-define=CUT=true it also lists every text that had to be cut short, and --dart-define=ONLY=de,ta picks languages.
const _listCuts = bool.fromEnvironment('CUT');
const _only = String.fromEnvironment('ONLY');
const _text = String.fromEnvironment('TEXT', defaultValue: '1');

void main() {
  final chosen = _only.isEmpty ? null : _only.split(',');
  for (final language in languages) {
    if (chosen != null && !chosen.contains(language.code)) continue;
    testWidgets('${language.english} fits a small phone', (tester) async {
      final problems = <String>{};
      var screen = '';
      final old = FlutterError.onError;
      FlutterError.onError = (details) {
        final place = RegExp(r'lib/\w+/\w+\.dart:\d+').firstMatch(details.toString())?[0] ?? '';
        problems.add('$screen: ${details.exceptionAsString().split('\n').first} $place');
      };
      Future<void> look(String name) async {
        screen = name;
        for (var i = 0; i < 3; i++) {
          await tester.pump(const Duration(milliseconds: 300));
        }
        if (!_listCuts) return;
        for (final text in tester.renderObjectList<RenderParagraph>(find.byType(RichText))) {
          if (text.attached && text.didExceedMaxLines) problems.add('$name: cut: ${text.text.toPlainText()}');
        }
      }

      Future<void> tap(Finder what) async {
        if (what.evaluate().isEmpty) {
          problems.add('$screen: nothing to tap: $what');
        } else {
          await tester.tap(what.first, warnIfMissed: false);
        }
      }

      final code = language.code;
      Future<void> open(Map<String, Object?> saved) async {
        await tester.pumpWidget(const SizedBox());
        await openApp(tester, saved, size: const Size(360, 640), scale: 1, text: double.parse(_text), rounds: 1);
      }

      await open({...prefs(role: '', language: code)});
      await look('welcome');
      await open({...savedFamily(), ...prefs(role: '', language: code)});
      await look('roles');
      await open({...savedFamily(extraMonths: earlier, bills: bills, budget: 7000), ...prefs(language: code)});
      await look('list');
      await tap(find.byIcon(LucideIcons.plus));
      await look('add');
      await open({...savedFamily(extraMonths: earlier, bills: bills, budget: 7000), ...prefs(language: code)});
      await tap(find.byIcon(LucideIcons.chartColumn));
      await look('spending');
      await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -500));
      await look('spending 2');
      await tap(find.byIcon(LucideIcons.users));
      await look('family');
      for (var i = 2; i < 6; i++) {
        await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -450));
        await look('family $i');
      }
      await open({...savedFamily(items: shoppingList, extraMonths: earlier, bills: bills), ...prefs(role: 'shopper', language: code)});
      await look('shop');
      await tap(find.byIcon(LucideIcons.shoppingCart));
      await look('cart');
      await tap(find.byIcon(LucideIcons.receiptText));
      await look('bills');
      await tap(find.text('Reliance Smart'));
      await look('bill');
      await open({...savedFamily(items: []), ...prefs(language: code)});
      await look('fresh');
      await open({...savedFamily(items: []), ...prefs(role: 'shopper', language: code)});
      await look('nothing to buy');
      FlutterError.onError = old;
      expect(problems, isEmpty, reason: '$code:\n${problems.join('\n')}');
    }, timeout: const Timeout(Duration(seconds: 30)));
  }
}
