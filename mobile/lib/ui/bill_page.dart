import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/estimates.dart';
import '../core/months.dart';
import '../core/quantity.dart';
import '../core/search.dart';
import '../data/app.dart';
import '../data/bill_scan.dart';
import '../data/models.dart';
import 'ads.dart';
import 'ask_ai.dart';
import 'drawings.dart';
import 'keys_sheet.dart';
import 'parts.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// A photo or PDF of a bill, read by the AI and then checked by a person.
Future<void> scanBill(BuildContext context, String month) async {
  final ref = ProviderScope.containerOf(context);
  if (!ref.read(appProvider).hasAi) {
    await showAiKey(context, instead: (text: context.s.typeBill, onTap: () => openBill(context, month)));
    if (!context.mounted || !ref.read(appProvider).hasAi) return;
  }
  final pages = await pickPages(context, title: context.s.scanBill, pdf: true);
  if (pages == null || !context.mounted) return;
  final items = ref.read(monthListProvider(month)).items;
  final bill = await waitFor(context, title: context.s.readingBill, work: () async {
    final answer = await ref.read(backendProvider)!.call('ai', {
      'task': 'bill',
      'items': [for (final item in items) '${item.localName} / ${item.englishName}, ${item.quantity}'],
      'files': [for (final page in pages) {'mimeType': page.mimeType, 'base64': page.base64}],
    });
    return readBill(answer, items);
  });
  if (bill != null && context.mounted) await openBill(context, month, scanned: bill);
}

/// Opens a saved bill, one that was just read, or an empty one to type.
Future<void> openBill(BuildContext context, String month, {Bill? bill, ScannedBill? scanned}) =>
    Navigator.push(context, MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => _BillPage(month, bill: bill, scanned: scanned)));

class _BillPage extends ConsumerStatefulWidget {
  const _BillPage(this.month, {this.bill, this.scanned});

  final String month;
  final Bill? bill;
  final ScannedBill? scanned;

  @override
  ConsumerState<_BillPage> createState() => _BillPageState();
}

class _BillPageState extends ConsumerState<_BillPage> {
  late final _store = TextEditingController(text: widget.bill?.store ?? widget.scanned?.store ?? ref.read(appProvider).family?.store ?? '');
  late final _total = TextEditingController(text: switch (widget.bill?.total ?? widget.scanned?.total) { final total? => plainNumber(total), _ => '' });
  late DateTime _date = DateTime.tryParse(widget.bill?.date ?? widget.scanned?.date ?? '') ?? now();
  late final List<BillLine> _lines = [...?widget.bill?.lines, ...?widget.scanned?.lines];

  /// Typed bills are for the things in the cart, so those are there already.
  late bool _typed = widget.bill == null && widget.scanned == null;

  @override
  void initState() {
    super.initState();
    unawaited(ref.read(billAdProvider).prepare());
    if (!_typed) return;
    final prices = ref.read(pricesProvider);
    final paid = ref.read(costsProvider(widget.month)).paidByItem;
    for (final item in _items.where((item) => item.checked && !paid.containsKey(item.id))) {
      _lines.add(BillLine.of(name: item.englishName.isEmpty ? item.localName : item.englishName, quantity: item.quantity.isEmpty ? '1' : item.quantity, amount: item.estimate(prices).total.roundToDouble(), item: item));
    }
  }

  @override
  void dispose() {
    _store.dispose();
    _total.dispose();
    super.dispose();
  }

  List<ListItem> get _items => ref.read(monthListProvider(widget.month)).items;
  ListItem? _itemOf(BillLine line) => _items.where((item) => item.id == line.itemId).firstOrNull;
  num get _sum => _lines.fold<num>(0, (sum, line) => sum + line.amount);
  num get _paid => double.tryParse(_total.text.replaceAll(',', '')) ?? _sum;

  void _save() {
    final prices = ref.read(pricesProvider);
    final saved = ref.read(dataProvider).prices;
    final lines = [for (final line in _lines) line.finished(_itemOf(line), prices)];
    final bill = Bill.of(
      id: widget.bill?.id ?? '${newId()}', month: widget.month, store: _store.text.trim(), date: dayKey(_date), //
      total: _paid, lines: lines,
    );
    final matched = [for (final line in _lines) ?_itemOf(line)];
    final app = ref.app;
    app.saveBill(bill, replacedPrices: {
      for (final line in _lines)
        if (_itemOf(line)?.catalogId case final id?)
          if (typedKey(id, line.quantity) case final key when saved.containsKey(key)) key,
    });
    // What is on a bill was bought, ticked or not.
    final unticked = matched.where((item) => !item.checked).toList();
    if (unticked.isNotEmpty) app.editItems(widget.month, unticked, {'checked': true, 'missing': null});
    app.showShopping(null);
    HapticFeedback.mediumImpact();
    final navigator = Navigator.of(context);
    navigator.pushReplacement(MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => _SavedPage(widget.month, bill)));
  }

  Future<void> _edit([BillLine? line]) async {
    final edited = await showSheet<(BillLine?,)>(context, builder: (_) => _LineSheet(widget.month, line));
    if (edited == null || !mounted) return;
    setState(() {
      final i = line == null ? -1 : _lines.indexWhere((old) => old.id == line.id);
      if (edited.$1 case final next?) {
        i < 0 ? _lines.add(next) : _lines[i] = next;
      } else if (i >= 0) {
        _lines.removeAt(i);
      }
      if (_typed) _total.text = plainNumber(_sum);
    });
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final difference = (_sum - _paid).abs() >= 1 && _lines.isNotEmpty;
    final store = Field(label: s.store, controller: _store, capitals: TextCapitalization.words, formatters: [LengthLimitingTextInputFormatter(40)]);
    final date = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 8), child: Text(s.date, style: Type.label.copyWith(color: c.muted))),
        Press(
          onTap: () async {
            final date = await showDatePicker(context: context, initialDate: _date, firstDate: DateTime(now().year - 3), lastDate: now());
            if (date != null && mounted) setState(() => _date = date);
          },
          child: Container(
            height: 56,
            padding: const EdgeInsets.symmetric(horizontal: 18),
            alignment: AlignmentDirectional.centerStart,
            decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(18)),
            child: Row(
              children: [
                Expanded(child: OneLine(w.day(_date), style: Type.name)),
                Icon(LucideIcons.calendar, size: 18, color: c.muted),
              ],
            ),
          ),
        ),
      ],
    );
    // With large letters the shop and the date each get their own line.
    final large = MediaQuery.textScalerOf(context).scale(10) > 12;

    return SubPage(
      title: widget.scanned != null ? s.checkBill : (_store.text.isEmpty || _typed ? s.typeBill : _store.text),
      text: w.month(widget.month),
      actions: [
        if (widget.bill case final bill?)
          RoundButton(
            LucideIcons.trash2,
            label: s.remove,
            front: c.danger,
            onTap: () async {
              if (!await confirm(context, title: s.deleteBill, action: s.remove) || !context.mounted) return;
              ref.app.removeBill(bill.id);
              Navigator.pop(context);
            },
          ),
      ],
      bottom: BigButton(s.save, onTap: _lines.isEmpty && _paid <= 0 ? null : _save),
      children: [
        if (large) ...[
          store,
          Padding(padding: const EdgeInsets.only(bottom: 16), child: date),
        ] else
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [Expanded(child: store), const SizedBox(width: 12), Expanded(child: date)],
          ),
        Field(
          label: s.total,
          controller: _total,
          keyboard: const TextInputType.numberWithOptions(decimal: true),
          style: Type.title,
          formatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.]')), LengthLimitingTextInputFormatter(10)],
          hint: plainNumber(_sum),
          prefix: w.symbol,
          onChanged: (_) => setState(() => _typed = false),
        ),
        if (difference)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Panel(
              radius: 18,
              padding: const EdgeInsets.fromLTRB(16, 13, 16, 13),
              child: Row(
                children: [
                  Icon(LucideIcons.info, size: 19, color: c.estimate),
                  const SizedBox(width: 12),
                  Expanded(child: Text(s.billDifference(w.money(_sum), w.money(_paid)), style: Type.small.copyWith(color: c.ink))),
                ],
              ),
            ),
          ),
        if (_lines.isNotEmpty)
          Panel(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Column(
              children: [
                for (final (i, line) in _lines.indexed) ...[
                  if (i > 0) Padding(padding: const EdgeInsetsDirectional.only(start: 72), child: Divider(color: c.line)),
                  _LineRow(line, _itemOf(line), onTap: () => _edit(line)),
                ],
              ],
            ),
          ),
        const SizedBox(height: 12),
        BigButton(s.addLine, tone: Tone.soft, icon: LucideIcons.plus, onTap: _edit),
      ],
    );
  }
}

class _LineRow extends StatelessWidget {
  const _LineRow(this.line, this.item, {required this.onTap});

  final BillLine line;
  final ListItem? item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final (c, s, w, item) = (context.c, context.s, context.w, this.item);
    final odd = looksWrong(name: line.name, quantity: line.quantity, amount: line.amount);
    final name = item == null ? line.name : w.name(item);
    final about = [
      w.quantity(line.quantity),
      if (item == null) s.notOnList else if (line.name.toLowerCase() != name.toLowerCase()) line.name,
    ].where((text) => text.isNotEmpty).join(' · ');
    return Press(
      onTap: onTap,
      depth: 0.985,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        child: Row(
          children: [
            if (item != null)
              ItemTile(art: artOf(item.key, item.category), category: item.category, size: 46)
            else
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(color: c.raised, borderRadius: BorderRadius.circular(15)),
                child: Icon(LucideIcons.receiptText, size: 20, color: c.muted),
              ),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.name.copyWith(fontSize: 16)),
                  Text(odd ? s.checkAmount : about, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: odd ? c.danger : c.muted)),
                ],
              ),
            ),
            const SizedBox(width: 10),
            Text(w.money(line.amount), style: Type.name),
          ],
        ),
      ),
    );
  }
}

/// One line of a bill. Returns the changed line, or a record with null to remove it.
class _LineSheet extends ConsumerStatefulWidget {
  const _LineSheet(this.month, this.line);

  final String month;
  final BillLine? line;

  @override
  ConsumerState<_LineSheet> createState() => _LineSheetState();
}

class _LineSheetState extends ConsumerState<_LineSheet> {
  late final _name = TextEditingController(text: widget.line?.name ?? '');
  late final _quantity = TextEditingController(text: widget.line?.quantity ?? '');
  late final _amount = TextEditingController(text: widget.line == null ? '' : plainNumber(widget.line!.amount));
  late ListItem? _item = ref.read(monthListProvider(widget.month)).items.where((item) => item.id == widget.line?.itemId).firstOrNull;

  @override
  void dispose() {
    for (final field in [_name, _quantity, _amount]) {
      field.dispose();
    }
    super.dispose();
  }

  void _save() {
    final item = _item;
    final name = _name.text.trim();
    final line = (widget.line ?? BillLine.of(name: name))
        .changed(
          name: name.isEmpty && item != null ? context.w.name(item) : name,
          quantity: _quantity.text.trim().isEmpty ? (item?.quantity ?? '1') : tidyQuantity(_quantity.text),
          amount: double.tryParse(_amount.text.replaceAll(',', '.')) ?? 0,
        )
        .forItem(item);
    Navigator.pop(context, (line,));
  }

  Future<void> _match() async {
    final picked = await showSheet<(ListItem?,)>(context, scroll: false, builder: (_) => _ItemPicker(widget.month));
    if (picked != null && mounted) setState(() => _item = picked.$1);
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, w, item) = (context.c, context.s, context.w, _item);
    final ready = (_name.text.trim().isNotEmpty || item != null) && (double.tryParse(_amount.text.replaceAll(',', '.')) ?? 0) > 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(widget.line?.name ?? s.addLine),
        Press(
          onTap: _match,
          child: Panel(
            radius: 20,
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                if (item != null)
                  ItemTile(art: artOf(item.key, item.category), category: item.category, size: 46)
                else
                  Container(width: 46, height: 46, decoration: BoxDecoration(color: c.raised, borderRadius: BorderRadius.circular(15)), child: Icon(LucideIcons.listChecks, size: 21, color: c.muted)),
                const SizedBox(width: 13),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(s.whichItem, style: Type.small.copyWith(color: c.muted)),
                      Text(item == null ? s.notOnList : w.name(item), style: Type.name),
                    ],
                  ),
                ),
                Icon(LucideIcons.chevronsUpDown, size: 18, color: c.muted),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        Field(label: s.itemName, controller: _name, hint: item == null ? null : w.name(item), formatters: [LengthLimitingTextInputFormatter(80)], onChanged: (_) => setState(() {})),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: Field(label: s.quantity, controller: _quantity, hint: item?.quantity ?? '1 kg', formatters: [LengthLimitingTextInputFormatter(20)])),
            const SizedBox(width: 12),
            Expanded(
              child: Field(
                label: s.paidFor,
                controller: _amount,
                keyboard: const TextInputType.numberWithOptions(decimal: true),
                formatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.,]')), LengthLimitingTextInputFormatter(9)],
                prefix: w.symbol,
                onChanged: (_) => setState(() {}),
              ),
            ),
          ],
        ),
        BigButton(s.save, onTap: ready ? _save : null),
        if (widget.line != null) ...[
          const SizedBox(height: 10),
          BigButton(s.remove, tone: Tone.danger, onTap: () => Navigator.pop(context, (null,))),
        ],
      ],
    );
  }
}

/// Picks the entry of the list that a bill line belongs to.
class _ItemPicker extends ConsumerStatefulWidget {
  const _ItemPicker(this.month);

  final String month;

  @override
  ConsumerState<_ItemPicker> createState() => _ItemPickerState();
}

class _ItemPickerState extends ConsumerState<_ItemPicker> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final items = ref.watch(monthListProvider(widget.month)).items;
    final shown = _query.trim().isEmpty
        ? items
        : [for (final (item, _) in SearchIndex([for (final item in items) (item, [item.localName, item.englishName, w.name(item)])]).find(_query)) item];
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.7,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(s.whichItem),
          TextField(onChanged: (text) => setState(() => _query = text), decoration: InputDecoration(hintText: s.search, prefixIcon: Icon(LucideIcons.search, size: 20, color: c.muted))),
          const SizedBox(height: 12),
          Expanded(
            child: ListView(
              children: [
                RowButton(icon: LucideIcons.circleSlash, title: s.notOnList, onTap: () => Navigator.pop(context, (null,))),
                for (final item in shown)
                  RowButton(
                    icon: LucideIcons.check,
                    leading: ItemTile(art: artOf(item.key, item.category), category: item.category, size: 44),
                    title: w.name(item),
                    text: w.quantity(item.quantity),
                    onTap: () => Navigator.pop(context, (item,)),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The moment after shopping: what it cost, against what was expected.
class _SavedPage extends ConsumerStatefulWidget {
  const _SavedPage(this.month, this.bill);

  final String month;
  final Bill bill;

  @override
  ConsumerState<_SavedPage> createState() => _SavedPageState();
}

class _SavedPageState extends ConsumerState<_SavedPage> {
  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final matched = ref.watch(costsProvider(widget.month)).matched;
    final saved = matched.estimated - matched.paid;
    return Scaffold(
      body: Stack(
        children: [
          SafeArea(
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: sideRoom(context, 24), vertical: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Spacer(),
                  const Center(child: BasketScene(['tomato', 'milk', 'banana', 'bread', 'coriander-leaves'], size: 210, color: Color(0xFF7C5CD6), tick: Colors.white)),
                  const SizedBox(height: 26),
                  Text(s.billSaved, textAlign: TextAlign.center, style: Type.heading.copyWith(color: c.muted)),
                  Center(child: Rolling(widget.bill.total.toDouble(), format: w.round, style: Type.display.copyWith(fontSize: 54, height: 1.15))),
                  const SizedBox(height: 10),
                  if (matched.count > 0)
                    Center(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 11),
                        decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(99)),
                        child: Text(
                          saved.abs() < 1 ? s.asExpected : (saved > 0 ? s.lessThanExpected(w.round(saved)) : s.moreThanExpected(w.round(-saved))),
                          textAlign: TextAlign.center,
                          style: Type.name,
                        ),
                      ),
                    ),
                  const Spacer(flex: 2),
                  BigButton(
                    s.done,
                    onTap: () {
                      Navigator.pop(context);
                      unawaited(ref.read(billAdProvider).show());
                    },
                  ),
                ],
              ),
            ),
          ),
          const Positioned.fill(child: Confetti()),
        ],
      ),
    );
  }
}
