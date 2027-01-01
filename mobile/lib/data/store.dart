import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'models.dart';

/// What this phone remembers, in one JSON file, so that the app opens at once and works without internet.
class Store {
  Store(this._file, [Json? saved]) : values = saved ?? {};

  /// Keeps nothing, for tests.
  Store.inMemory([Json? saved]) : this(null, saved);

  static Future<Store> open(Directory folder) async {
    final file = File('${folder.path}/monthbasket.json');
    try {
      return Store(file, jsonDecode(await file.readAsString()) as Json);
    } on Object {
      // A first start, or a file that cannot be read. The family's data comes back from the server.
      return Store(file);
    }
  }

  final File? _file;
  final Json values;
  Timer? _timer;
  Future<void> _writing = Future.value();

  Json section(String name) => (values[name] as Map?)?.cast<String, Object?>() ?? {};

  void save(Json changed) {
    values.addAll(changed);
    _timer ??= Timer(const Duration(milliseconds: 250), flush);
  }

  /// Writes now. The rename makes sure that a phone that dies halfway keeps the old file.
  Future<void> flush() {
    _timer?.cancel();
    _timer = null;
    final file = _file;
    if (file == null) return Future.value();
    final text = jsonEncode(values);
    return _writing = _writing.then((_) async {
      final draft = File('${file.path}.new');
      await draft.writeAsString(text, flush: true);
      await draft.rename(file.path);
    }).catchError((Object _) {});
  }
}
