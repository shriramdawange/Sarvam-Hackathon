import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/realtime/sync_provider.dart';
import '../../../core/supabase/supabase_bootstrap.dart';
import '../../../core/widgets/app_states.dart';
import '../../auth/data/auth_repository.dart';

class ProfileSummary {
  const ProfileSummary({required this.fullName, required this.currency, required this.locale});
  final String? fullName;
  final String currency;
  final String locale;
}

/// Reads the signed-in user's own profile row. RLS allows only that row.
final profileProvider = FutureProvider.autoDispose<ProfileSummary?>((ref) async {
  final uid = ref.watch(userIdProvider);
  if (uid == null) return null;
  final row = await supabase.from('profiles').select('full_name, currency, locale').eq('id', uid).maybeSingle();
  if (row == null) return null;
  return ProfileSummary(
    fullName: row['full_name'] as String?,
    currency: row['currency'] as String? ?? 'INR',
    locale: row['locale'] as String? ?? 'en',
  );
});

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _signingOut = false;

  Future<void> _signOut() async {
    setState(() => _signingOut = true);
    try {
      await const AuthRepository().signOut();
      // The router redirect sends the user to /login when the session ends.
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not sign out. Try again.')));
      }
    } finally {
      if (mounted) setState(() => _signingOut = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final email = supabase.auth.currentUser?.email ?? '';
    final profile = ref.watch(profileProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SectionCard(
            child: Row(
              children: [
                CircleAvatar(
                  radius: 28,
                  child: Text(_initials(profile.valueOrNull?.fullName ?? email)),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        profile.valueOrNull?.fullName?.isNotEmpty == true
                            ? profile.valueOrNull!.fullName!
                            : 'PaisaSense user',
                        style: theme.textTheme.titleMedium,
                      ),
                      Text(email, style: theme.textTheme.bodyMedium),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          SectionCard(
            title: 'Account',
            child: Column(
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.currency_rupee),
                  title: const Text('Currency'),
                  trailing: Text(profile.valueOrNull?.currency ?? 'INR'),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.sync),
                  title: const Text('Sync'),
                  subtitle: const Text('Live. Changes on the web appear here within seconds.'),
                  trailing: Icon(Icons.check_circle_outline, color: theme.colorScheme.primary),
                ),
                const ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(Icons.open_in_browser),
                  title: Text('Accounts, consents and imports'),
                  subtitle: Text('Manage these in Settings on the web app.'),
                ),
              ],
            ),
          ),
          if (profile.hasError) ...[
            const SizedBox(height: 12),
            const Text('Could not load your profile details.'),
          ],
          const SizedBox(height: 24),
          FilledButton.tonalIcon(
            onPressed: _signingOut ? null : _signOut,
            icon: _signingOut
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.logout),
            label: const Text('Sign out'),
          ),
          const SizedBox(height: 24),
          Text(
            'PaisaSense AI companion · version 1.0.0',
            textAlign: TextAlign.center,
            style: theme.textTheme.labelSmall,
          ),
        ],
      ),
    );
  }
}

String _initials(String source) {
  final parts = source.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
  return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
}
