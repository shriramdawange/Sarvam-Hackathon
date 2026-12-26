import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../core/supabase/supabase_bootstrap.dart';

/// Thin wrapper over Supabase Auth. Accounts are the same ones the web app uses.
class AuthRepository {
  const AuthRepository();

  Future<void> signIn({required String email, required String password}) {
    return supabase.auth.signInWithPassword(email: email, password: password);
  }

  Future<void> signUp({required String email, required String password, required String fullName}) {
    // full_name is copied into profiles by the handle_new_user trigger, the same as on the web.
    return supabase.auth.signUp(
      email: email,
      password: password,
      data: {'full_name': fullName},
    );
  }

  Future<void> signOut() => supabase.auth.signOut();
}

/// Maps auth errors to messages that are safe to show.
String authErrorMessage(Object error) {
  if (error is AuthException) {
    final message = error.message.toLowerCase();
    if (message.contains('invalid login credentials')) return 'Email or password is incorrect.';
    if (message.contains('email not confirmed')) return 'Confirm your email first, then sign in.';
    if (message.contains('already registered')) return 'An account with this email already exists.';
    if (message.contains('password')) return 'Use a stronger password (at least 8 characters).';
    if (message.contains('rate limit') || message.contains('too many requests')) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    return 'We couldn’t complete sign-in. Please check your details and try again.';
  }
  return 'Something went wrong. Please try again.';
}
