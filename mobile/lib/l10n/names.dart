import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'languages.dart';

/// What the built-in items are called in one language, by item id. Marathi and English come with the items.
class ItemNames {
  const ItemNames(this.code, this.byId);

  final String code;
  final Map<int, String> byId;

  static const none = ItemNames('en', {});

  static ItemNames of(BuildContext context) => Localizations.of<ItemNames>(context, ItemNames) ?? none;
}

/// The languages with a file in assets/names.
const namedLanguages = {'ar', 'as', 'bn', 'de', 'es', 'fa', 'fil', 'fr', 'gu', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'ms', 'ne', 'nl', 'or', 'pa', 'pl', 'pt', 'ru', 'sw', 'ta', 'te', 'th', 'tr', 'uk', 'ur', 'vi', 'zh', 'zh_Hant'};

final _loaded = <String, ItemNames>{};

/// The names already read, without waiting.
ItemNames? namesNow(String code) => _loaded[code];

Future<ItemNames> loadNames(String code) async {
  final file = namedLanguages.contains(code) ? code : languageOf(code).near;
  if (file == null || !namedLanguages.contains(file)) return ItemNames(code, const {});
  return _loaded[code] ??= ItemNames(code, {
    for (final line in (await rootBundle.loadString('assets/names/$file.txt', cache: false)).split('\n'))
      if (line.split('\t') case [final id, final name]) int.parse(id): name,
  });
}

class ItemNamesDelegate extends LocalizationsDelegate<ItemNames> {
  const ItemNamesDelegate();

  @override
  bool isSupported(Locale locale) => true;

  @override
  Future<ItemNames> load(Locale locale) {
    final code = codeOf(locale);
    final ready = namesNow(code);
    return ready == null ? loadNames(code) : SynchronousFuture(ready);
  }

  @override
  bool shouldReload(ItemNamesDelegate old) => false;
}
