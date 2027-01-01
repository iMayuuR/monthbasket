import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import 'about.dart';
import 'add_page.dart';
import 'bills_page.dart';
import 'family_page.dart';
import 'list_page.dart';
import 'months.dart';
import 'parts.dart';
import 'prefs.dart';
import 'role_page.dart';
import 'shop_page.dart';
import 'spending_page.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Room that a page leaves free for the floating bar.
double roomBelow(BuildContext context) => 108 + MediaQuery.viewPaddingOf(context).bottom;

typedef _Tab = ({IconData icon, String title, int? count, Widget page});

/// The main pages of a role, with a floating bar to move between them.
class Home extends ConsumerStatefulWidget {
  const Home({super.key, required this.role});

  final Role role;

  @override
  ConsumerState<Home> createState() => HomeState();
}

class HomeState extends ConsumerState<Home> {
  int _tab = 0;

  static HomeState of(BuildContext context) => context.findAncestorStateOfType<HomeState>()!;

  void show(int tab) {
    if (tab != _tab) setState(() => _tab = tab);
  }

  @override
  Widget build(BuildContext context) {
    final s = context.s;
    final month = ref.watch(monthProvider);
    final List<_Tab> tabs;
    if (widget.role == Role.maker) {
      tabs = [
        (icon: LucideIcons.listChecks, title: s.tabList, count: null, page: const ListPage()),
        (icon: LucideIcons.chartColumn, title: s.tabSpending, count: null, page: const SpendingPage()),
        (icon: LucideIcons.users, title: s.tabFamily, count: null, page: const FamilyPage()),
      ];
    } else {
      final items = ref.watch(monthListProvider(month)).items;
      final inCart = items.where((item) => item.checked).length;
      tabs = [
        (icon: LucideIcons.shoppingBasket, title: s.tabToBuy, count: items.length - inCart, page: const ShopPage()),
        (icon: LucideIcons.shoppingCart, title: s.tabCart, count: inCart, page: const CartPage()),
        (icon: LucideIcons.receiptText, title: s.tabBills, count: null, page: const BillsPage()),
      ];
    }
    return PopScope(
      canPop: _tab == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) show(0);
      },
      child: Scaffold(
        resizeToAvoidBottomInset: false,
        body: Stack(
          children: [
            Positioned.fill(
              child: AnimatedSwitcher(
                duration: context.still ? Duration.zero : Motion.normal,
                switchInCurve: Motion.ease,
                transitionBuilder: (child, animation) => FadeTransition(
                  opacity: animation,
                  child: SlideTransition(position: Tween(begin: const Offset(0, 0.015), end: Offset.zero).animate(animation), child: child),
                ),
                child: KeyedSubtree(key: ValueKey(_tab), child: tabs[_tab].page),
              ),
            ),
            PositionedDirectional(
              start: 0,
              end: 0,
              bottom: 0,
              child: _Bar(
                tabs: tabs,
                tab: _tab,
                onTab: (tab) {
                  HapticFeedback.selectionClick();
                  show(tab);
                },
                onAdd: widget.role == Role.maker ? () => openAdd(context, month) : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar({required this.tabs, required this.tab, required this.onTab, this.onAdd});

  final List<_Tab> tabs;
  final int tab;
  final ValueChanged<int> onTab;
  final VoidCallback? onAdd;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: EdgeInsets.fromLTRB(16, 26, 16, 14 + MediaQuery.viewPaddingOf(context).bottom),
      // The list fades out behind the bar.
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [c.bg.withValues(alpha: 0), c.bg.withValues(alpha: 0.92)], stops: const [0, 0.75]),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Flexible(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(33),
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18),
                child: Container(
                  height: 66,
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(
                    color: c.raised.withValues(alpha: context.isDark ? 0.86 : 0.92),
                    borderRadius: BorderRadius.circular(33),
                    border: Border.all(color: c.line),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      // Long words in the open tab give way. The icons of the others never do.
                      for (final (i, item) in tabs.indexed)
                        if (_BarButton(item, on: i == tab, onTap: () => onTab(i)) case final button) i == tab ? Flexible(child: button) : button,
                    ],
                  ),
                ),
              ),
            ),
          ),
          if (onAdd case final onAdd?) ...[
            const SizedBox(width: 10),
            Press(
              onTap: () {
                HapticFeedback.lightImpact();
                onAdd();
              },
              label: context.s.addItems,
              depth: 0.9,
              child: Container(
                width: 66,
                height: 66,
                decoration: BoxDecoration(color: c.accent, shape: BoxShape.circle, boxShadow: [BoxShadow(color: c.accent.withValues(alpha: 0.35), blurRadius: 18, offset: const Offset(0, 6))]),
                child: Icon(LucideIcons.plus, size: 30, color: c.accentInk),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _BarButton extends StatelessWidget {
  const _BarButton(this.tab, {required this.on, required this.onTap});

  final _Tab tab;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final count = tab.count ?? 0;
    return Press(
      onTap: onTap,
      selected: on,
      label: count > 0 ? '${tab.title}, $count' : tab.title,
      depth: 0.94,
      child: AnimatedContainer(
        duration: Motion.normal,
        curve: Motion.ease,
        height: 52,
        padding: EdgeInsets.symmetric(horizontal: on ? 18 : 15),
        decoration: BoxDecoration(color: on ? c.accent : c.accent.withValues(alpha: 0), borderRadius: BorderRadius.circular(26)),
        child: ExcludeSemantics(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(tab.icon, size: 22, color: on ? c.accentInk : c.muted),
              Flexible(
                child: AnimatedSize(
                  duration: context.still ? Duration.zero : Motion.normal,
                  curve: Motion.ease,
                  child: on
                      ? Padding(
                          padding: const EdgeInsetsDirectional.only(start: 9),
                          child: OneLine(tab.title, style: Type.label.copyWith(fontSize: 15, fontWeight: FontWeight.w700, color: c.accentInk)),
                        )
                      : const SizedBox(height: 20),
                ),
              ),
              if (count > 0) ...[
                const SizedBox(width: 7),
                Container(
                  constraints: const BoxConstraints(minWidth: 22),
                  height: 22,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: on ? c.accentInk.withValues(alpha: 0.18) : c.line, borderRadius: BorderRadius.circular(11)),
                  child: Text('$count', style: Type.tiny.copyWith(color: on ? c.accentInk : c.ink, height: 1)),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// The top of a main page: the month, whether everything is saved, and whose screen this is.
class MonthHeader extends ConsumerWidget {
  const MonthHeader({super.key, this.title});

  /// Instead of the month, on pages that are not about one.
  final String? title;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final month = ref.watch(monthProvider);
    final (family, phase) = ref.watch(appProvider.select((app) => (app.family?.name ?? '', app.phase)));
    final c = context.c;
    final heading = Text(title ?? context.w.month(month), maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.title);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 10, 4, 14),
          child: Row(
            children: [
              Expanded(
                child: title != null
                    ? Semantics(header: true, child: heading)
                    : Press(
                        onTap: () => chooseMonth(context),
                        label: '${context.w.month(month)}. ${context.s.months}',
                        depth: 0.98,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Flexible(child: heading),
                                const SizedBox(width: 6),
                                Icon(LucideIcons.chevronDown, size: 22, color: c.muted),
                              ],
                            ),
                            if (phase == Phase.ready && family.isNotEmpty)
                              Text(family, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: c.muted)),
                          ],
                        ),
                      ),
              ),
              const SizedBox(width: 12),
              const RoleSwitch(),
            ],
          ),
        ),
        const _SyncNote(),
      ],
    );
  }
}

/// Only there when changes are waiting for internet, or when there is a newer app.
class _SyncNote extends ConsumerWidget {
  const _SyncNote();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = ref.watch(appProvider.select((app) => app.unsent ? app.status : SyncStatus.idle));
    final newer = ref.watch(newVersionProvider).value;
    final (text, icon) = switch (status) {
      SyncStatus.offline => (context.s.offline, LucideIcons.wifiOff),
      SyncStatus.failed => (context.s.notSaved, LucideIcons.cloudAlert),
      _ when newer != null => (context.s.newVersion, LucideIcons.download),
      _ => (null, LucideIcons.cloud),
    };
    final download = icon == LucideIcons.download ? newer : null;
    return AnimatedSize(
      duration: context.still ? Duration.zero : Motion.normal,
      curve: Motion.ease,
      child: text == null
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Semantics(
                liveRegion: true,
                child: Press(
                  onTap: download == null ? null : () => getNewVersion(download),
                  child: Panel(
                    radius: 16,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                    child: Row(
                      children: [
                        Icon(icon, size: 18, color: download == null ? context.c.muted : context.c.accent),
                        const SizedBox(width: 12),
                        Expanded(child: Text(text, style: download == null ? Type.small : Type.label)),
                      ],
                    ),
                  ),
                ),
              ),
            ),
    );
  }
}

/// A main page: its header, then slivers, pulled down to fetch what the others changed.
class MainPage extends ConsumerWidget {
  const MainPage({super.key, required this.slivers, this.title});

  final List<Widget> slivers;
  final String? title;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final side = sideRoom(context);
    return RefreshIndicator(
      onRefresh: () => ref.read(appProvider.notifier).sync(),
      color: context.c.accentInk,
      backgroundColor: context.c.accent,
      edgeOffset: MediaQuery.viewPaddingOf(context).top,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverSafeArea(
            bottom: false,
            sliver: SliverPadding(padding: EdgeInsets.symmetric(horizontal: side), sliver: SliverToBoxAdapter(child: MonthHeader(title: title))),
          ),
          for (final sliver in slivers) SliverPadding(padding: EdgeInsets.symmetric(horizontal: side), sliver: sliver),
          SliverToBoxAdapter(child: SizedBox(height: roomBelow(context))),
        ],
      ),
    );
  }
}
