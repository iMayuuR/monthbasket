import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;

import '../data/app.dart';

enum Role { maker, shopper }

/// What this phone remembers about how its owner likes the app.
class Prefs {
  const Prefs({this.role, this.theme = ThemeMode.system, this.language = 'en', this.second});

  /// Null until someone has picked one.
  final Role? role;
  final ThemeMode theme;
  final String language;

  /// Another language to show the names of items in, next to [language]. Empty for none, null while nobody chose.
  final String? second;
}

final prefsProvider = NotifierProvider<PrefsNotifier, Prefs>(PrefsNotifier.new);

class PrefsNotifier extends Notifier<Prefs> {
  @override
  Prefs build() {
    final saved = ref.read(storeProvider).section('prefs');
    return Prefs(
      role: Role.values.where((role) => role.name == saved['role']).firstOrNull,
      theme: ThemeMode.values.where((theme) => theme.name == saved['theme']).firstOrNull ?? ThemeMode.system,
      language: saved['language'] as String? ?? 'en',
      second: saved['second'] as String?,
    );
  }

  void _set(String name, Object? value) {
    final store = ref.read(storeProvider);
    store.save({'prefs': {...store.section('prefs'), name: value}});
    state = build();
  }

  void setRole(Role? role) => _set('role', role?.name);
  void setTheme(ThemeMode theme) => _set('theme', theme.name);
  void setLanguage(String code) => _set('language', code);
  void setSecond(String code) => _set('second', code);
}
