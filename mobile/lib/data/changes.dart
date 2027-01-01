import '../core/catalog.dart';
import 'models.dart';

/// Changes made on this phone that the server has not confirmed yet, in the form that app_sync in
/// supabase/migrations takes them:
///
/// ```
/// months:  {"2027-01": {"items": {"<id>": {"full": {…}, "set": {…}} or null}, "budget": 5000 or null}}
/// prices:  {"<key>": 42 or null}
/// catalog: {"<item id>": {…} or null}
/// bills:   {"<id>": {…} or null}
/// ```
///
/// Null removes something. For a list entry, `set` holds only the changed fields, so that two people can change
/// one entry at the same time, and `full` brings it back if someone else removed it meanwhile.
typedef Changes = Json;

Json _map(Object? value) => value == null ? {} : (value as Map).cast<String, Object?>();

/// One set of changes after another, as one.
Changes mergeChanges(Changes older, Changes newer) {
  if (older.isEmpty) return newer;
  if (newer.isEmpty) return older;
  final months = {..._map(older['months'])};
  _map(newer['months']).forEach((key, value) {
    final (before, after) = (_map(months[key]), _map(value));
    final items = {..._map(before['items'])};
    _map(after['items']).forEach((id, change) {
      if (change == null || !items.containsKey(id)) {
        items[id] = change;
      } else {
        // Brought back after it was removed here: every field counts as changed, because the server may still have it.
        final earlier = items[id] == null ? _map(_map(change)['full']) : _map(_map(items[id])['set']);
        items[id] = {'full': _map(change)['full'], 'set': {...earlier, ..._map(_map(change)['set'])}};
      }
    });
    months[key] = {...before, ...after, 'items': items};
  });
  return {
    if (months.isNotEmpty) 'months': months,
    for (final part in const ['prices', 'catalog', 'bills'])
      if (older.containsKey(part) || newer.containsKey(part)) part: {..._map(older[part]), ..._map(newer[part])},
  };
}

/// What the family sees: the server's data with this phone's changes on top.
FamilyData applyChanges(FamilyData data, Changes changes) {
  if (changes.isEmpty) return data;
  final months = {...data.months};
  _map(changes['months']).forEach((key, value) {
    final change = _map(value);
    final list = months[key] ?? const MonthList();
    months[key] = MonthList(
      items: _patch(list.items, _map(change['items'])),
      budget: change.containsKey('budget') ? change['budget'] as num? : list.budget,
    );
  });
  Map<String, T> patched<T>(Map<String, T> before, String part, T Function(String id, Object value) read) {
    if (!changes.containsKey(part)) return before;
    final after = {...before};
    _map(changes[part]).forEach((id, value) => value == null ? after.remove(id) : after[id] = read(id, value));
    return after;
  }

  return FamilyData(
    months: months,
    prices: patched(data.prices, 'prices', (_, value) => value as num),
    catalog: patched(data.catalog, 'catalog', (id, value) => CatalogItem.fromJson(num.parse(id), _map(value))),
    bills: patched(data.bills, 'bills', (_, value) => Bill(_map(value))),
  );
}

List<ListItem> _patch(List<ListItem> items, Json patches) {
  if (patches.isEmpty) return items;
  final known = <String>{};
  ListItem change(Json base, Json patch) => ListItem({...base, ..._map(patch['set'])}..removeWhere((_, value) => value == null));
  return [
    for (final item in items)
      if (known.add('${item.id}'))
        if (!patches.containsKey('${item.id}')) item else if (patches['${item.id}'] case final Object patch) change(item.json, _map(patch)),
    for (final MapEntry(key: id, value: patch) in patches.entries)
      if (patch != null && !known.contains(id)) change(_map(_map(patch)['full']), _map(patch)),
  ];
}

/// Small builders for the changes the app makes.
Changes monthChange(String month, {Json items = const {}, Object? budget = _keep}) => {
      'months': {
        month: {'items': items, if (!identical(budget, _keep)) 'budget': budget},
      },
    };
const _keep = Object();

Json addedItem(ListItem item) => {'${item.id}': {'full': item.json, 'set': <String, Object?>{}}};

/// The whole entry as it is now, also over what others changed. For Undo.
Json restoredItem(ListItem item) => {'${item.id}': {'full': item.json, 'set': item.json}};

/// A null in [set] clears that field.
Json changedItem(ListItem item, Json set) => {
      '${item.id}': {'full': {...item.json, ...set}..removeWhere((_, value) => value == null), 'set': set},
    };

Json removedItem(ListItem item) => {'${item.id}': null};
