import 'package:flutter/foundation.dart';
import 'api_client.dart';

class PasswordResetService {
  static Future<bool> sendResetCode(String email) async {
    try {
      await ApiClient.post('/auth/password-reset/request',
          body: {'email': email}, auth: false);
      return true;
    } on ApiException catch (e) {
      debugPrint('Erro ao enviar código: ${e.message}');
      return false;
    }
  }

  /// Retorna o resetToken se o código for válido, ou null caso contrário.
  static Future<String?> verifyResetCode(String email, String code) async {
    try {
      final body = await ApiClient.post('/auth/password-reset/verify',
          body: {'email': email, 'code': code}, auth: false);
      return body['resetToken'] as String?;
    } on ApiException catch (e) {
      debugPrint('Erro ao verificar código: ${e.message}');
      return null;
    }
  }

  static Future<bool> confirmarNovaSenha({
    required String email,
    required String resetToken,
    required String novaSenha,
  }) async {
    try {
      await ApiClient.post('/auth/password-reset/confirm',
          body: {'email': email, 'resetToken': resetToken, 'newPassword': novaSenha},
          auth: false);
      return true;
    } on ApiException catch (e) {
      debugPrint('Erro ao confirmar nova senha: ${e.message}');
      return false;
    }
  }
}
