import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/catalog.dart';
import '../core/estimates.dart';
import '../core/months.dart';
import 'backend.dart';
import 'changes.dart';
import 'models.dart';
import 'store.dart';

final storeProvider = Provider<Store>((ref) => throw UnimplementedError());

/// Null when the app runs without a server, as in some tests.
final backendProvider = Provider<Backend?>((ref) => null);

enum Phase {
  /// Nobody has chosen how to use the app on this phone yet.
  welcome,

  /// A list on this phone only.
  local,

  /// Signed in, but in no family.
  noFamily,
  ready,
}

enum SyncStatus { idle, working, offline, failed }

/// The money of the country that this phone is set to. The app sets it when it starts.
String phoneCurrency = 'INR';

class AppState {
  const AppState({
    required this.phase,
    this.family,
    this.members = const [],
    this.me,
    this.data = const FamilyData(),
    this.keys = const {},
    this.freeAi = 0,
    this.status = SyncStatus.idle,
    this.unsent = false,
    this.shopping = const {},
    this.ownCurrency = 'INR',
  });

  final Phase phase;
  final Family? family;
  final List<Member> members;
  final String? me;

  /// The family's data with this phone's own changes on top.
  final FamilyData data;
  final Map<String, SharedKey> keys;

  /// How often the family can still use MonthBasket's own AI this month.
  final int freeAi;
  final SyncStatus status;

  /// Changes wait on this phone for internet.
  final bool unsent;

  /// The people who are in the shop right now.
  final Set<String> shopping;

  /// For a list without a family, and for the family that this phone may start.
  final String ownCurrency;

  Member? get myself => members.where((member) => member.id == me).firstOrNull;
  bool get isOwner => phase == Phase.local || (myself?.owner ?? false);
  Member? member(String? id) => members.where((member) => member.id == id).firstOrNull;
  bool get hasAi => keys.containsKey('ai') || freeAi > 0;
  String get currency => family?.currency ?? ownCurrency;
}

final appProvider = NotifierProvider<App, AppState>(App.new);

/// The family's lists on this phone. Every change shows at once, is kept on the phone, and goes to the server as soon
/// as there is internet.
class App extends Notifier<AppState> {
  late final Store _store = ref.read(storeProvider);
  late final Backend? _backend = ref.read(backendProvider);

  /// Tells this phone's own changes from the others'.
  late final String device = _store.values['device'] as String? ?? _newDevice();

  /// What the server answered last, and changes on their way to it or waiting here.
  late Json _known = _store.section('known');
  late Changes _sending = _store.section('sending');
  late Changes _pending = _store.section('pending');
  FamilyData _server = const FamilyData();

  Timer? _soon;
  bool _busy = false;
  bool _again = false;
  int _failures = 0;
  String? _listeningTo;
  Set<String> _shopping = const {};
  SyncStatus _status = SyncStatus.idle;

  @override
  AppState build() {
    ref.onDispose(() {
      _soon?.cancel();
      _backend?.stopListening();
    });
    _server = _readKnown();
    return _state();
  }

  String _newDevice() {
    final device = List.generate(4, (_) => Random.secure().nextInt(1 << 32).toRadixString(36)).join();
    _store.save({'device': device});
    return device;
  }

  bool get _isLocal => _store.values['local'] == true;
  Login? get _login {
    final login = _store.section('login');
    return login.isEmpty ? null : (email: login['email'] as String, password: login['password'] as String);
  }

  bool get _hasAccount => _login != null || _backend?.me != null;

  FamilyData _readKnown() {
    Json value(String part) => ((_known[part] as Map?)?['value'] as Map?)?.cast<String, Object?>() ?? {};
    return FamilyData(
      months: {for (final MapEntry(:key, :value) in ((_known['months'] as Map?) ?? {}).entries) key as String: MonthList.fromJson((value as Map).cast())},
      prices: value('prices').cast<String, num>(),
      catalog: {for (final MapEntry(:key, :value) in value('catalog').entries) key: CatalogItem.fromJson(num.parse(key), (value as Map).cast())},
      bills: {for (final MapEntry(:key, :value) in value('bills').entries) key: Bill((value as Map).cast())},
    );
  }

  AppState _state() {
    final family = _known['family'] as Map?;
    return AppState(
      phase: _hasAccount ? (family == null ? Phase.noFamily : Phase.ready) : (_isLocal ? Phase.local : Phase.welcome),
      family: family == null ? null : Family.fromJson(family.cast()),
      members: [for (final member in (_known['members'] as List?) ?? const []) Member.fromJson((member as Map).cast())],
      me: _backend?.me ?? _store.values['me'] as String?,
      data: applyChanges(applyChanges(_server, _sending), _pending),
      keys: {
        for (final MapEntry(:key, :value) in ((_known['keys'] as Map?) ?? {}).entries)
          key as String: (provider: (value as Map)['provider'] as String, hint: value['hint'] as String),
      },
      freeAi: (_known['free_ai'] as num? ?? 0).toInt(),
      status: _status,
      unsent: _hasAccount && (_sending.isNotEmpty || _pending.isNotEmpty),
      shopping: _shopping,
      ownCurrency: _store.values['currency'] as String? ?? phoneCurrency,
    );
  }

  void _keep() => _store.save({'known': _known, 'sending': _sending, 'pending': _pending});

  // -------------------------------------------------------------------------
  // Changing the family's data
  // -------------------------------------------------------------------------

  void change(Changes change) {
    if (change.isEmpty) return;
    _pending = mergeChanges(_pending, change);
    _keep();
    state = _state();
    syncSoon();
  }

  MonthList list(String month) => state.data.months[month] ?? const MonthList();

  void addItems(String month, Iterable<ListItem> items) =>
      change(monthChange(month, items: {for (final item in items) ...addedItem(item)}));
  void editItem(String month, ListItem item, Json set) => change(monthChange(month, items: changedItem(item, set)));
  void editItems(String month, Iterable<ListItem> items, Json set) =>
      change(monthChange(month, items: {for (final item in items) ...changedItem(item, set)}));
  void removeItems(String month, Iterable<ListItem> items) =>
      change(monthChange(month, items: {for (final item in items) ...removedItem(item)}));
  void restoreItems(String month, Iterable<ListItem> items) =>
      change(monthChange(month, items: {for (final item in items) ...restoredItem(item)}));
  void setBudget(String month, num? budget) => change(monthChange(month, budget: budget));
  void setPrices(Map<String, num?> prices) => change({'prices': prices});
  void saveCatalogItem(CatalogItem item) => change({'catalog': {'${item.id}': item.toJson()}});
  void resetCatalogItem(num id) => change({'catalog': {'$id': null}});

  /// A newer bill beats a price that someone typed before, so those go.
  void saveBill(Bill bill, {Iterable<String> replacedPrices = const []}) => change({
        'bills': {bill.id: bill.json},
        if (replacedPrices.isNotEmpty) 'prices': {for (final key in replacedPrices) key: null},
      });
  void removeBill(String id) => change({'bills': {id: null}});

  // -------------------------------------------------------------------------
  // Keeping in step with the server
  // -------------------------------------------------------------------------

  void syncSoon([Duration wait = const Duration(milliseconds: 500)]) {
    if (!_hasAccount || _backend == null) return;
    _soon?.cancel();
    _soon = Timer(wait, () => unawaited(sync()));
  }

  Future<void> sync() async {
    final backend = _backend;
    if (backend == null || !_hasAccount) return;
    if (_busy) {
      _again = true;
      return;
    }
    _busy = true;
    _soon?.cancel();
    try {
      do {
        _again = false;
        _sending = mergeChanges(_sending, _pending);
        _pending = {};
        _status = SyncStatus.working;
        state = _state();
        await _ensureSignedIn(backend);
        _receive(await backend.sync(known: _versions(), changes: _sending, device: device));
        _sending = {};
        _failures = 0;
        _status = SyncStatus.idle;
        _keep();
        state = _state();
      } while (_again || _pending.isNotEmpty);
      _listen(backend);
    } on AppError catch (error) {
      _status = error.code == 'offline' ? SyncStatus.offline : SyncStatus.failed;
      if (error.code == 'signed_out') await backend.signOut();
      _keep();
      state = _state();
      _failures++;
      syncSoon(Duration(seconds: min(300, 3 * pow(2, min(_failures, 7)).toInt())));
    } finally {
      _busy = false;
    }
  }

  Future<void> _ensureSignedIn(Backend backend) async {
    if (backend.me == null) {
      if (_login case final login?) await backend.signIn(login);
    }
    if (backend.me case final me?) _store.save({'me': me});
  }

  Json _versions() => {
        'months': {for (final MapEntry(:key, :value) in ((_known['months'] as Map?) ?? {}).entries) key as String: (value as Map)['version']},
        for (final part in const ['prices', 'catalog', 'bills']) part: (_known[part] as Map?)?['version'],
      };

  /// A part that did not change comes back as only its version, so the copy here stays.
  void _receive(Json answer) {
    if (answer['family'] == null) {
      _forget();
      return;
    }
    Object? fresh(Object? got, Object? had) => got is Map ? got : had;
    final had = (_known['months'] as Map?) ?? {};
    _known = {
      for (final part in const ['family', 'members', 'keys', 'free_ai']) part: answer[part],
      'months': {for (final MapEntry(:key, :value) in (answer['months'] as Map).entries) key as String: fresh(value, had[key])},
      for (final part in const ['prices', 'catalog', 'bills']) part: fresh(answer[part], _known[part]),
    };
    _server = _readKnown();
  }

  /// This person is in no family now, so the family's lists leave this phone.
  void _forget() {
    _known = {};
    _sending = {};
    _pending = {};
    _server = const FamilyData();
    _shopping = const {};
    _backend?.stopListening();
    _listeningTo = null;
  }

  void _listen(Backend backend) {
    final family = state.family?.id;
    if (family == null || family == _listeningTo) return;
    _listeningTo = family;
    backend.listen(
      family,
      device: device,
      onChange: () => syncSoon(const Duration(milliseconds: 150)),
      onShopping: (people) {
        _shopping = people.difference({backend.me});
        state = _state();
      },
    );
  }

  // -------------------------------------------------------------------------
  // Accounts and families
  // -------------------------------------------------------------------------

  void useWithoutAccount() {
    _store.save({'local': true});
    state = _state();
  }

  /// [keepList] brings along what was written on this phone before.
  Future<void> startFamily({required String family, required String name, required int avatar}) async {
    final currency = state.ownCurrency;
    await _enter('start', 'start_family', {'family_name': family}, {'family': family}, name, avatar, keepList: true);
    if (state.family case final started? when started.currency != currency) await editFamily({'currency': currency});
  }

  Future<void> joinFamily({required String code, required String name, required int avatar, bool keepList = false}) =>
      _enter('join', 'enter_family', {'code': code}, {'code': code}, name, avatar, keepList: keepList);

  Future<void> _enter(String route, String rpc, Json rpcBody, Json body, String name, int avatar, {required bool keepList}) async {
    final backend = _backend;
    if (backend == null) throw const AppError('offline');
    if (_hasAccount) {
      await _ensureSignedIn(backend);
      final person = {'person_name': name, 'person_avatar': avatar};
      await (route == 'start' ? backend.startFamily({...rpcBody, ...person}) : backend.enterFamily({...rpcBody, ...person}));
    } else {
      final login = await backend.makeAccount(route, {...body, 'name': name, 'avatar': avatar});
      // Kept before signing in: without it a lost connection here would lose the account.
      _store.save({'login': {'email': login.email, 'password': login.password}});
      await _store.flush();
    }
    if (!keepList) _pending = {};
    _store.save({'local': false});
    await sync();
    if (_status != SyncStatus.idle) throw AppError(_status == SyncStatus.offline ? 'offline' : 'server');
  }

  /// After signing in with an email or Google. [moveCode] is the guest's that this phone had before.
  Future<void> signedIn({String? moveCode}) async {
    final backend = _backend;
    if (backend?.me == null) return;
    if (moveCode != null) await backend!.rpc('use_move_code', {'code': moveCode});
    _store.save({'login': <String, Object?>{}, 'local': false});
    await sync();
  }

  Future<void> leave() async {
    await _backend!.delete('family_members', {'user_id': _backend.me!});
    await signOut();
  }

  Future<void> deleteAccount() async {
    await _backend!.rpc('delete_my_account');
    await signOut();
  }

  /// A guest who signs out cannot come back, so the screens offer leaving instead.
  Future<void> signOut() async {
    _soon?.cancel();
    _forget();
    _store.save({'login': <String, Object?>{}, 'local': false, 'me': null});
    await _backend?.signOut();
    _keep();
    await _store.flush();
    state = _state();
  }

  Future<void> removeMember(Member member) async {
    await _backend!.delete('family_members', {'user_id': member.id});
    await sync();
  }

  Future<void> handOver(Member member) async {
    await _backend!.rpc('hand_over_family', {'person': member.id});
    await sync();
  }

  Future<void> newCode() async {
    await _backend!.rpc('new_family_code');
    await sync();
  }

  Future<void> editFamily(Json fields) async {
    await _backend!.update('families', 'id', state.family!.id, fields);
    await sync();
  }

  Future<void> setCurrency(String currency) async {
    if (state.family != null) return editFamily({'currency': currency});
    _store.save({'currency': currency});
    state = _state();
  }

  Future<void> editMe({String? name, int? avatar}) async {
    await _backend!.update('family_members', 'user_id', _backend.me!, {'display_name': ?name, 'avatar': ?avatar});
    await sync();
  }

  Future<void> saveKey(String kind, String provider, String key) async {
    await _backend!.call('key', {'kind': kind, 'provider': provider, 'key': key});
    await sync();
  }

  Future<void> removeKey(String kind) async {
    await _backend!.delete('family_keys', {'family_id': state.family!.id, 'kind': kind});
    await sync();
  }

  void showShopping(String? month) => unawaited(_backend?.showShopping(month));
}

// ---------------------------------------------------------------------------
// What the screens work out from the family's data
// ---------------------------------------------------------------------------

final dataProvider = Provider<FamilyData>((ref) => ref.watch(appProvider.select((app) => app.data)));

final pricesProvider = Provider<Prices>((ref) {
  final bills = ref.watch(dataProvider.select((data) => data.bills));
  return Prices(
    learned: learnPrices([
      for (final bill in bills.values)
        for (final line in bill.lines) BillPrice(key: line.itemKey, date: bill.date, quantity: line.quantity, amount: line.amount),
    ]),
    saved: ref.watch(dataProvider.select((data) => data.prices)),
    rupees: ref.watch(appProvider.select((app) => app.currency == 'INR')),
  );
});

final catalogProvider = Provider<List<CatalogItem>>((ref) => applyOverlay(ref.watch(dataProvider.select((data) => data.catalog))));

/// The month on screen. It starts at the list that is being written now.
final monthProvider = NotifierProvider<ShownMonth, String>(ShownMonth.new);

class ShownMonth extends Notifier<String> {
  @override
  String build() => listMonth(now());

  void show(String month) => state = month;
}

final monthListProvider = Provider.family<MonthList, String>((ref, month) => ref.watch(dataProvider.select((data) => data.months[month])) ?? const MonthList());

class MonthCosts {
  const MonthCosts({required this.estimated, required this.paid, required this.toBuy, required this.inCart, required this.matched, required this.extras, required this.paidByItem, required this.unknown});

  /// The whole list, at the prices expected before shopping.
  final double estimated;

  /// Sum of the bills, or null without one.
  final double? paid;

  /// Expected cost of what is on no bill yet, by whether it is ticked.
  final double toBuy;
  final double inCart;

  /// Entries found on bills: what was expected and what was paid.
  final ({double estimated, double paid, int count}) matched;

  /// Paid for things that were not on the list.
  final ({double paid, int count}) extras;
  final Map<num, double> paidByItem;

  /// Entries without any known price.
  final int unknown;
}

MonthCosts monthCosts(String month, List<ListItem> items, Iterable<Bill> allBills, Prices prices) {
  final bills = allBills.where((bill) => bill.month == month).toList();
  final ids = {for (final item in items) item.id};
  final paidByItem = <num, double>{};
  final expected = <num, double>{};
  var (extraPaid, extraCount) = (0.0, 0);
  for (final line in bills.expand((bill) => bill.lines)) {
    final id = line.itemId;
    if (id == null || !ids.contains(id)) {
      extraPaid += line.amount;
      extraCount++;
      continue;
    }
    paidByItem[id] = (paidByItem[id] ?? 0) + line.amount;
    if (line.estimated case final estimated?) expected.putIfAbsent(id, estimated.toDouble);
  }
  var (estimated, toBuy, inCart, unknown) = (0.0, 0.0, 0.0, 0);
  var (matchedEstimated, matchedPaid, matchedCount) = (0.0, 0.0, 0);
  for (final item in items) {
    final estimate = item.estimate(prices);
    if (estimate.source == EstimateSource.unknown) unknown++;
    // Bills change future estimates, so an entry on a bill keeps its original one.
    final cost = expected[item.id] ?? estimate.total;
    estimated += cost;
    if (paidByItem[item.id] case final paid?) {
      matchedEstimated += cost;
      matchedPaid += paid;
      matchedCount++;
    } else if (item.checked) {
      inCart += cost;
    } else {
      toBuy += cost;
    }
  }
  return MonthCosts(
    estimated: estimated,
    paid: bills.isEmpty ? null : bills.fold<double>(0, (sum, bill) => sum + bill.total),
    toBuy: toBuy,
    inCart: inCart,
    matched: (estimated: matchedEstimated, paid: matchedPaid, count: matchedCount),
    extras: (paid: extraPaid, count: extraCount),
    paidByItem: paidByItem,
    unknown: unknown,
  );
}

final costsProvider = Provider.family<MonthCosts, String>((ref, month) => monthCosts(
      month, ref.watch(monthListProvider(month)).items, ref.watch(dataProvider.select((data) => data.bills)).values, ref.watch(pricesProvider), //
    ));

/// Amounts this family took of an item before, newest first, by price key.
final habitsProvider = Provider<Map<String, List<String>>>((ref) {
  final months = ref.watch(dataProvider.select((data) => data.months));
  final entries = [for (final list in months.values) ...list.items]..sort((a, b) => b.addedAt.compareTo(a.addedAt));
  final habits = <String, List<String>>{};
  for (final item in entries) {
    if (item.quantity.isEmpty) continue;
    final amounts = habits[item.key] ??= [];
    if (!amounts.contains(item.quantity)) amounts.add(item.quantity);
  }
  return habits;
});

/// What the family usually buys: entries of earlier months, those in most months first. Each once, as it was last.
final usualItemsProvider = Provider.family<List<ListItem>, String>((ref, month) {
  final months = ref.watch(dataProvider.select((data) => data.months));
  final earlier = months.keys.where((key) => key.compareTo(month) < 0).toList()..sort((a, b) => b.compareTo(a));
  final (latest, count) = (<String, ListItem>{}, <String, int>{});
  for (final key in earlier.take(6)) {
    for (final item in {for (final item in months[key]!.items) item.key: item}.values) {
      latest.putIfAbsent(item.key, () => item);
      count.update(item.key, (n) => n + 1, ifAbsent: () => 1);
    }
  }
  final order = latest.keys.toList();
  return [for (final (_, key) in order.indexed.toList()..sort((a, b) => count[b.$2] != count[a.$2] ? count[b.$2]! - count[a.$2]! : a.$1 - b.$1)) latest[key]!];
});
