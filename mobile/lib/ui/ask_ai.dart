import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import 'drawings.dart';
import 'keys_sheet.dart';
import 'parts.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// True when this family can use AI. Otherwise it offers to add a key, or says who can.
Future<bool> readyForAi(BuildContext context, WidgetRef ref) async {
  if (ref.read(appProvider).hasAi) return true;
  await showAiKey(context);
  return context.mounted && ref.read(appProvider).hasAi;
}

/// A photo or PDF, as the server wants it.
typedef Page = ({String mimeType, String base64});

/// Asks where the pages come from and returns them, or null when nothing was chosen.
Future<List<Page>?> pickPages(BuildContext context, {required String title, bool pdf = false}) async {
  final s = context.s;
  final source = await showSheet<String>(
    context,
    builder: (context) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(title),
        RowGroup([
          RowButton(icon: LucideIcons.camera, title: s.takePhoto, onTap: () => Navigator.pop(context, 'camera')),
          RowButton(icon: LucideIcons.images, title: s.choosePhoto, onTap: () => Navigator.pop(context, 'gallery')),
          if (pdf) RowButton(icon: LucideIcons.fileText, title: s.choosePdf, onTap: () => Navigator.pop(context, 'pdf')),
        ]),
      ],
    ),
  );
  if (source == null) return null;
  if (source == 'pdf') {
    final file = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: const ['pdf']);
    return file == null ? null : [(mimeType: 'application/pdf', base64: base64Encode(await file.readAsBytes()))];
  }
  final picker = ImagePicker();
  // Sharp enough for the small print of a bill, small enough for a slow connection.
  const width = 1700.0;
  const height = 3400.0;
  const quality = 78;
  final photos = source == 'camera'
      ? [?await picker.pickImage(source: ImageSource.camera, maxWidth: width, maxHeight: height, imageQuality: quality)]
      : await picker.pickMultiImage(maxWidth: width, maxHeight: height, imageQuality: quality, limit: 6);
  if (photos.isEmpty) return null;
  return [
    for (final photo in photos)
      (mimeType: photo.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg', base64: base64Encode(await photo.readAsBytes())),
  ];
}

/// Shows that the AI is at work, and its answer's problem with a way to try again. Null when the person gave up.
Future<T?> waitFor<T>(BuildContext context, {required String title, required Future<T> Function() work}) =>
    Navigator.push<T>(context, MaterialPageRoute(fullscreenDialog: true, builder: (_) => _Waiting(title, work)));

class _Waiting<T> extends StatefulWidget {
  const _Waiting(this.title, this.work);

  final String title;
  final Future<T> Function() work;

  @override
  State<_Waiting<T>> createState() => _WaitingState<T>();
}

class _WaitingState<T> extends State<_Waiting<T>> {
  Object? _problem;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    setState(() => _problem = null);
    try {
      final answer = await widget.work();
      HapticFeedback.mediumImpact();
      if (mounted) Navigator.pop(context, answer);
    } on Object catch (error) {
      if (mounted) setState(() => _problem = error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = context.s;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: sideRoom(context, 24), vertical: 8),
          child: Column(
            children: [
              const Align(alignment: AlignmentDirectional.centerStart, child: BackCircle(close: true)),
              const Spacer(),
              if (_problem case final problem?) ...[
                Problem(context.w.error(problem)),
                const SizedBox(height: 16),
                BigButton(s.tryAgain, icon: LucideIcons.rotateCw, onTap: _start),
              ] else ...[
                const _Reading(),
                const SizedBox(height: 34),
                Text(widget.title, textAlign: TextAlign.center, style: Type.title),
                const SizedBox(height: 8),
                Text(s.takesAMinute, textAlign: TextAlign.center, style: Type.body.copyWith(color: context.c.muted)),
              ],
              const Spacer(flex: 2),
            ],
          ),
        ),
      ),
    );
  }
}

/// A basket that things keep dropping into while the AI reads.
class _Reading extends StatefulWidget {
  const _Reading();

  @override
  State<_Reading> createState() => _ReadingState();
}

class _ReadingState extends State<_Reading> with SingleTickerProviderStateMixin {
  static const _loads = [
    ['tomato', 'milk', 'bread'],
    ['rice', 'banana', 'tea', 'carrot'],
    ['bath-soap', 'biscuits', 'onion', 'spinach', 'apple'],
  ];
  late final _turn = AnimationController(vsync: this, duration: const Duration(milliseconds: 6600))..repeat();

  @override
  void dispose() {
    _turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _turn,
        builder: (context, _) {
          final load = context.still ? 0 : (_turn.value * _loads.length).floor().clamp(0, _loads.length - 1);
          return BasketScene(_loads[load], key: ValueKey(load), size: 220, color: brandOrange, tick: Colors.white);
        },
      );
}
