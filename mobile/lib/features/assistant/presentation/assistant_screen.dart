import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../data/assistant_repository.dart';

class _ChatMessage {
  const _ChatMessage({required this.fromUser, required this.text, this.engine, this.pendingActions = const []});

  final bool fromUser;
  final String text;
  final String? engine;
  final List<String> pendingActions;
}

class AssistantScreen extends ConsumerStatefulWidget {
  const AssistantScreen({super.key});

  @override
  ConsumerState<AssistantScreen> createState() => _AssistantScreenState();
}

class _AssistantScreenState extends ConsumerState<AssistantScreen> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  final List<_ChatMessage> _messages = [
    const _ChatMessage(
      fromUser: false,
      text: 'Ask about your spending, EMIs, loans, goals or whether you can afford a purchase. '
          'I answer from your recorded transactions only.',
    ),
  ];

  String? _conversationId;
  bool _busy = false;

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final question = _input.text.trim();
    if (question.isEmpty || _busy) return;
    _input.clear();
    setState(() {
      _messages.add(_ChatMessage(fromUser: true, text: question));
      _busy = true;
    });
    _scrollToEnd();

    try {
      final reply = await ref.read(assistantRepositoryProvider).ask(question, conversationId: _conversationId);
      if (!mounted) return;
      setState(() {
        _conversationId = reply.conversationId.isEmpty ? _conversationId : reply.conversationId;
        _messages.add(_ChatMessage(
          fromUser: false,
          text: reply.answer,
          engine: reply.engine,
          pendingActions: reply.pendingActions,
        ));
      });
    } catch (error) {
      if (!mounted) return;
      final message = error is AppException ? error.message : 'Something went wrong. Please try again.';
      setState(() => _messages.add(_ChatMessage(fromUser: false, text: message)));
    } finally {
      if (mounted) setState(() => _busy = false);
      _scrollToEnd();
    }
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('AI Assistant'),
        actions: [
          IconButton(
            tooltip: 'New conversation',
            icon: const Icon(Icons.add_comment_outlined),
            onPressed: _busy
                ? null
                : () => setState(() {
                      _conversationId = null;
                      _messages.removeRange(1, _messages.length);
                    }),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              padding: const EdgeInsets.all(16),
              itemCount: _messages.length,
              itemBuilder: (context, index) => _Bubble(message: _messages[index]),
            ),
          ),
          if (_busy) const LinearProgressIndicator(minHeight: 2),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _input,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: const InputDecoration(hintText: 'Ask about your money…'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: 'Send',
                    onPressed: _busy ? null : _send,
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text(
              'Educational guidance, not regulated financial advice.',
              style: theme.textTheme.labelSmall,
            ),
          ),
        ],
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message});

  final _ChatMessage message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isUser = message.fromUser;
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.82),
        child: Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: isUser ? theme.colorScheme.primaryContainer : theme.colorScheme.surfaceContainerHighest,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SelectableText(message.text),
              if (message.engine != null) ...[
                const SizedBox(height: 6),
                Text(
                  switch (message.engine) {
                    'sarvam' => 'Sarvam AI',
                    'local' => 'Offline engine',
                    _ => 'Fallback',
                  },
                  style: theme.textTheme.labelSmall,
                ),
              ],
              if (message.pendingActions.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text('Proposed on the web app for your approval:', style: theme.textTheme.labelMedium),
                for (final action in message.pendingActions) Text('• $action'),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
