import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/env.dart';
import '../supabase/supabase_bootstrap.dart';

/// User-facing error from the API or Supabase, with a message safe to show.
class AppException implements Exception {
  const AppException(this.message);
  final String message;

  @override
  String toString() => message;
}

/// Dio client for the Next.js API. Every request carries the signed-in user's Supabase access token.
/// The server verifies that token, and all reads and writes run under RLS. No secret is stored here.
final dioProvider = Provider<Dio>((ref) {
  final dio = Dio(
    BaseOptions(
      baseUrl: Env.apiBaseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 60),
      headers: {'Accept': 'application/json'},
    ),
  );

  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) {
        final token = supabase.auth.currentSession?.accessToken;
        if (token != null) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
    ),
  );

  return dio;
});

/// Converts Dio failures into messages the UI can show. Server error bodies are used only when they
/// are the API's own `{ "error": "..." }` shape.
AppException toAppException(Object error) {
  if (error is AppException) return error;
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map && data['error'] is String) {
      return AppException(data['error'] as String);
    }
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.connectionError) {
      return const AppException('Could not reach PaisaSense. Check your connection and try again.');
    }
    if (error.response?.statusCode == 401) {
      return const AppException('Your session has expired. Please sign in again.');
    }
  }
  return const AppException('Something went wrong. Please try again.');
}
