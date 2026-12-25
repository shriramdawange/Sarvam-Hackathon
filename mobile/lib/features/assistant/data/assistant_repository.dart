import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// Answer from `POST /api/assistant`. The server runs the same agent loop and tools as the web assistant.
class AssistantReply {
  const AssistantReply({
    required this.conversationId,
    required this.answer,
    required this.engine,
    required this.pendingActions,
  });

  final String conversationId;
  final String answer;

  /// "sarvam" when the Sarvam model answered, "local" for the offline engine.
  final String engine;

  /// Write actions the model proposed. They are never executed from the app. Approve them on the web.
  final List<String> pendingActions;
}

class AssistantRepository {
  const AssistantRepository(this._dio);

  final Dio _dio;

  Future<AssistantReply> ask(String question, {String? conversationId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/api/assistant',
        data: {
          'question': question,
          if (conversationId != null) 'conversationId': conversationId,
        },
      );
      final data = response.data ?? const <String, dynamic>{};
      final pending = data['pendingActions'];
      return AssistantReply(
        conversationId: data['conversationId'] as String? ?? conversationId ?? '',
        answer: data['answer'] as String? ?? 'No answer was returned.',
        engine: data['mode'] as String? ?? 'local',
        pendingActions: pending is List
            ? pending
                .map((e) => e is Map ? _describe((e['name'] ?? 'action').toString()) : e.toString())
                .toList()
            : const [],
      );
    } catch (error) {
      throw toAppException(error);
    }
  }
}

final assistantRepositoryProvider = Provider<AssistantRepository>((ref) {
  return AssistantRepository(ref.watch(dioProvider));
});

/// "create_budget_draft" becomes "Create budget draft".
String _describe(String toolName) {
  final words = toolName.replaceAll('_', ' ').trim();
  if (words.isEmpty) return 'Proposed action';
  return '${words[0].toUpperCase()}${words.substring(1)}';
}
