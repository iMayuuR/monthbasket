import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/catalog.dart';
import '../core/estimates.dart';
import '../core/quantity.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'drawings.dart';
import 'parts.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Everything about one entry. Changes are kept as they are made.
Future<void> showItem(BuildContext context, String month, ListItem item) => showSheet<void>(context, builder: (_) => _ItemSheet(month, item.id));

class _ItemSheet extends ConsumerWidget {
  const _ItemSheet(this.month, this.id);

  final String month;
  final num id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final item = ref.watch(monthListProvider(month)).items.where((item) => item.id == id).firstOrNull;
    // Someone else may remove it while it is open here.
    if (item == null) return const SizedBox(height: 200);
    final (c, s, w) = (context.c, context.s, context.w);
    final estimate = item.estimate(ref.watch(pricesProvider));
    final by = ref.watch(appProvider.select((app) => app.members.length > 1 ? app.member(item.addedBy) : null));
    final other = w.otherName(item);
    final catalogItem = _catalogItem(ref, item);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            ItemTile(art: artOf(item.key, item.category), category: item.category, size: 84),
            const SizedBox(width: 18),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Semantics(header: true, child: Text(w.name(item), style: Type.title.copyWith(fontSize: 25, height: 1.2))),
                  if (other != null) Text(other, style: Type.body.copyWith(color: c.muted)),
                ],
              ),
            ),
            RoundButton(LucideIcons.pencil, label: s.edit, size: 42, onTap: () => editCatalogItem(context, catalogItem, month: month, entry: item)),
          ],
        ),
        const SizedBox(height: 22),
        QuantityStepper(
          text: w.quantity(item.quantity),
          height: 58,
          onStep: (direction) {
            if (stepQuantity(item.quantity, direction) == null) Navigator.pop(context);
            ref.step(context, month, item, direction);
          },
        ),
        const SizedBox(height: 12),
        QuantityPicks(
          options: quantityOptions(catalogItem, ref.watch(habitsProvider)[item.key] ?? const []),
          chosen: item.quantity,
          onPick: (quantity) => ref.app.editItem(month, item, {'quantity': quantity}),
        ),
        const SizedBox(height: 20),
        RowGroup([
          RowButton(
            icon: LucideIcons.indianRupee,
            leading: _Symbol(w.symbol),
            title: estimate.source == EstimateSource.unknown ? s.noPrice : w.money(estimate.total),
            text: estimate.source == EstimateSource.unknown ? null : '${s.perUnit(w.money(estimate.rate), w.perUnit(estimate.unit))} · ${w.source(estimate.source)}',
            onTap: () => editPrice(context, month, item),
          ),
          RowButton(
            icon: LucideIcons.messageSquareText,
            title: item.note.isEmpty ? s.note : item.note,
            text: item.note.isEmpty ? s.noteHint : null,
            onTap: () => editNote(context, month, item),
          ),
          if (by != null) RowButton(icon: LucideIcons.user, leading: Face(by.avatar, size: 40), title: s.addedBy(by.name)),
        ]),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: BigButton(
                s.remove,
                tone: Tone.danger,
                onTap: () {
                  Navigator.pop(context);
                  ref.takeOff(context, month, item);
                },
              ),
            ),
            const SizedBox(width: 10),
            Expanded(child: BigButton(s.done, onTap: () => Navigator.pop(context))),
          ],
        ),
      ],
    );
  }
}

CatalogItem _catalogItem(WidgetRef ref, ListItem item) =>
    ref.read(catalogProvider).where((known) => known.id == item.catalogId).firstOrNull ??
    CatalogItem(id: item.catalogId ?? newId(), localName: item.localName, englishName: item.englishName, category: item.category);

class _Symbol extends StatelessWidget {
  const _Symbol(this.symbol);

  final String symbol;

  @override
  Widget build(BuildContext context) => Container(
        width: 40,
        height: 40,
        padding: const EdgeInsets.all(8),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: context.c.raised, borderRadius: BorderRadius.circular(13)),
        child: FittedBox(child: Text(symbol, style: Type.heading)),
      );
}

/// Common amounts, and a field for any other.
class QuantityPicks extends StatelessWidget {
  const QuantityPicks({super.key, required this.options, required this.chosen, required this.onPick});

  final List<String> options;
  final String chosen;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final option in {for (final option in options) context.w.quantity(option): option}.values)
            Pick(context.w.quantity(option), on: context.w.quantity(option) == context.w.quantity(chosen), onTap: () => onPick(option)),
          Pick(
            context.s.otherQuantity,
            on: false,
            icon: LucideIcons.pencil,
            onTap: () async {
              final typed = await askText(context, title: context.s.otherQuantity, label: context.s.quantity, text: chosen);
              if (typed != null && typed.isNotEmpty) onPick(tidyQuantity(typed));
            },
          ),
        ],
      );
}

/// A sheet with one field. Returns what was typed, or null.
Future<String?> askText(BuildContext context, {required String title, required String label, String text = '', String? help, String? hint, int lines = 1, int most = 200}) =>
    showSheet<String>(context, builder: (_) => _AskText(title: title, label: label, text: text, help: help, hint: hint, lines: lines, most: most));

class _AskText extends StatefulWidget {
  const _AskText({required this.title, required this.label, required this.text, this.help, this.hint, required this.lines, required this.most});

  final String title, label, text;
  final String? help, hint;
  final int lines, most;

  @override
  State<_AskText> createState() => _AskTextState();
}

class _AskTextState extends State<_AskText> {
  late final _text = TextEditingController(text: widget.text)..selection = TextSelection(baseOffset: 0, extentOffset: widget.text.length);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _save() => Navigator.pop(context, _text.text.trim());

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(widget.title),
          Field(
            label: widget.label,
            controller: _text,
            help: widget.help,
            hint: widget.hint,
            autofocus: true,
            maxLines: widget.lines,
            formatters: [LengthLimitingTextInputFormatter(widget.most)],
            action: widget.lines == 1 ? TextInputAction.done : null,
            onSubmitted: (_) => _save(),
          ),
          BigButton(context.s.save, onTap: _save),
        ],
      );
}

Future<void> editNote(BuildContext context, String month, ListItem item) async {
  final app = ProviderScope.containerOf(context).read(appProvider.notifier);
  final note = await askText(context, title: context.s.note, label: context.s.noteHint, text: item.note);
  if (note != null && note != item.note) app.editItem(month, item, {'note': note.isEmpty ? null : note});
}

/// People know what the amount they buy costs, not the rate, so that is what they type.
Future<void> editPrice(BuildContext context, String month, ListItem item) => showSheet<void>(context, builder: (_) => _PriceSheet(month, item));

class _PriceSheet extends ConsumerStatefulWidget {
  const _PriceSheet(this.month, this.item);

  final String month;
  final ListItem item;

  @override
  ConsumerState<_PriceSheet> createState() => _PriceSheetState();
}

class _PriceSheetState extends ConsumerState<_PriceSheet> {
  late final _estimate = widget.item.estimate(ref.read(pricesProvider));
  late final _price = TextEditingController(
    text: _estimate.source == EstimateSource.typed ? plainNumber(_estimate.total) : '',
  );

  @override
  void dispose() {
    _price.dispose();
    super.dispose();
  }

  void _save(double? total) {
    final item = widget.item;
    final rate = total == null ? null : total / quantityOf(item.quantity).amount;
    // With the item's own rate, next month's entry knows the price too.
    if (item.catalogId case final id?) {
      ref.app.setPrices({typedKey(id, item.quantity): rate});
      if (item.price != null) ref.app.editItem(widget.month, item, {'price': null});
    } else {
      ref.app.editItem(widget.month, item, {'price': rate});
    }
    HapticFeedback.lightImpact();
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final item = widget.item;
    final total = double.tryParse(_price.text.replaceAll(',', '.'));
    final amount = quantityOf(item.quantity);
    final bought = ref.watch(pricesProvider).learned[item.key]?.history.take(4).toList() ?? const [];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(w.name(item)),
        Field(
          label: s.priceFor(w.quantity(item.quantity)),
          controller: _price,
          autofocus: true,
          keyboard: const TextInputType.numberWithOptions(decimal: true),
          formatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.,]')), LengthLimitingTextInputFormatter(8)],
          style: Type.title,
          hint: _estimate.source == EstimateSource.unknown ? null : plainNumber(_estimate.total.roundToDouble()),
          prefix: w.symbol,
          help: total == null || total <= 0
              ? (_estimate.source == EstimateSource.unknown ? null : '${w.source(_estimate.source)}: ${s.perUnit(w.money(_estimate.rate), w.perUnit(_estimate.unit))}')
              : s.perUnit(w.money(total / amount.amount), w.perUnit(amount.unit)),
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => total == null || total <= 0 ? null : _save(total),
        ),
        if (bought.isNotEmpty) ...[
          Padding(padding: const EdgeInsets.fromLTRB(4, 2, 4, 10), child: Text(s.billPrice, style: Type.label.copyWith(color: c.muted))),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final entry in bought)
                if (unitRate(amount, entry.price) case final rate?)
                  Pick('${w.money(rate * amount.amount)}  ·  ${w.day(DateTime.parse(entry.date))}', on: false, onTap: () => setState(() => _price.text = plainNumber((rate * amount.amount * 100).round() / 100))),
            ],
          ),
          const SizedBox(height: 20),
        ],
        BigButton(s.save, onTap: total == null || total <= 0 ? null : () => _save(total)),
        if (_estimate.source == EstimateSource.typed) ...[
          const SizedBox(height: 10),
          BigButton(s.remove, tone: Tone.plain, onTap: () => _save(null)),
        ],
      ],
    );
  }
}

/// The name and aisle of something, for this list and for the lists to come.
Future<void> editCatalogItem(BuildContext context, CatalogItem item, {String? month, ListItem? entry}) =>
    showSheet<void>(context, builder: (_) => _CatalogSheet(item, month: month, entry: entry));

class _CatalogSheet extends ConsumerStatefulWidget {
  const _CatalogSheet(this.item, {this.month, this.entry});

  final CatalogItem item;
  final String? month;
  final ListItem? entry;

  @override
  ConsumerState<_CatalogSheet> createState() => _CatalogSheetState();
}

class _CatalogSheetState extends ConsumerState<_CatalogSheet> {
  TextEditingController? _name;
  late String _category = widget.item.category;
  late String _before;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_name != null) return;
    _before = context.w.nameOf(widget.item);
    _name = TextEditingController(text: _before);
  }

  @override
  void dispose() {
    _name?.dispose();
    super.dispose();
  }

  void _save() {
    final name = _name!.text.trim();
    final item = widget.item;
    // A family that reads Marathi and English keeps the other name. For everyone else there is only one name.
    final (w, renamed, same) = (context.w, name != _before, item.localName == item.englishName);
    final keepsEnglish = w.code == 'mr' && !same;
    final keepsMarathi = w.code == 'en' && w.second?.code == 'mr' && !same;
    final changed = item.copyWith(
      localName: renamed && !keepsMarathi ? name : null,
      englishName: renamed && !keepsEnglish ? name : null,
      category: _category,
    );
    ref.app.saveCatalogItem(changed);
    if ((widget.month, widget.entry) case (final month?, final entry?)) {
      ref.app.editItem(month, entry, {'catalogItemId': changed.id, 'marathiName': changed.localName, 'name': changed.englishName, 'category': changed.category});
    }
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(context.s.edit),
          Field(label: context.s.itemName, controller: _name!, capitals: TextCapitalization.words, formatters: [LengthLimitingTextInputFormatter(60)], onChanged: (_) => setState(() {})),
          CategoryPicks(_category, onPick: (category) => setState(() => _category = category)),
          const SizedBox(height: 22),
          BigButton(context.s.save, onTap: _name!.text.trim().isEmpty ? null : _save),
        ],
      );
}

class CategoryPicks extends StatelessWidget {
  const CategoryPicks(this.chosen, {super.key, required this.onPick});

  final String chosen;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text(context.s.category, style: Type.label.copyWith(color: context.c.muted))),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final category in categories) Pick(context.w.category(category), on: category == chosen, onTap: () => onPick(category))],
          ),
        ],
      );
}
