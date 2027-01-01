import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'drawings.dart';
import 'prefs.dart';
import 'theme.dart';
import 'widgets.dart';

String roleName(BuildContext context, Role role) => role == Role.maker ? context.s.maker : context.s.shopper;

/// Who holds this phone: the one who writes the list, or the one who buys.
class RolePage extends ConsumerWidget {
  const RolePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final size = MediaQuery.sizeOf(context);
    final picture = ((size.width - 72) / 2).clamp(110.0, 200.0);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                const Entrance(child: Logo(size: 60)),
                const SizedBox(height: 26),
                Entrance(order: 1, child: Semantics(header: true, child: Text(context.s.whoShops, textAlign: TextAlign.center, style: Type.title))),
                const SizedBox(height: 38),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 24,
                  runSpacing: 28,
                  children: [
                    for (final role in Role.values)
                      Entrance(
                        order: 2 + role.index,
                        child: Press(
                          depth: 0.93,
                          onTap: () {
                            HapticFeedback.mediumImpact();
                            ref.read(prefsProvider.notifier).setRole(role);
                          },
                          child: SizedBox(
                            width: picture,
                            child: Column(
                              children: [
                                RoleAvatar(role, size: picture),
                                const SizedBox(height: 16),
                                Text(roleName(context, role), textAlign: TextAlign.center, style: Type.heading),
                                const SizedBox(height: 2),
                                Text(role == Role.maker ? context.s.makerText : context.s.shopperText, textAlign: TextAlign.center, style: Type.small.copyWith(color: context.c.muted)),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The picture at the top of the main pages. It switches between the two roles.
class RoleSwitch extends ConsumerWidget {
  const RoleSwitch({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(prefsProvider.select((prefs) => prefs.role)) ?? Role.maker;
    return Press(
      depth: 0.9,
      label: '${roleName(context, role)}. ${context.s.whoShops}',
      onTap: () => showSheet<void>(
        context,
        builder: (context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetTitle(context.s.whoShops),
            for (final option in Role.values)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Press(
                  selected: option == role,
                  onTap: () {
                    HapticFeedback.mediumImpact();
                    Navigator.pop(context);
                    ref.read(prefsProvider.notifier).setRole(option);
                  },
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: context.c.surface,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: option == role ? roleColor(context, option) : Colors.transparent, width: 2.5),
                    ),
                    child: Row(
                      children: [
                        RoleAvatar(option, size: 64),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(roleName(context, option), style: Type.heading),
                              Text(option == Role.maker ? context.s.makerText : context.s.shopperText, style: Type.small.copyWith(color: context.c.muted)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
      child: AnimatedSwitcher(
        duration: Motion.normal,
        transitionBuilder: (child, animation) => ScaleTransition(scale: animation, child: child),
        child: RoleAvatar(role, key: ValueKey(role)),
      ),
    );
  }
}
