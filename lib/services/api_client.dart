import 'dart:convert';
import 'dart:typed_data';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int statusCode;
  final String code;
  final String message;

  ApiException(this.statusCode, this.code, this.message);

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

class ApiClient {
  static const String baseUrl =
      String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:3000/api');

  static Future<Map<String, String>> _headers({bool auth = true, bool json = true}) async {
    final headers = <String, String>{};
    if (json) headers['Content-Type'] = 'application/json';
    if (auth) {
      final token = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (token != null) headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  static Uri _uri(String path, [Map<String, String>? query]) =>
      Uri.parse('$baseUrl$path').replace(queryParameters: query);

  static dynamic _decode(http.Response res) {
    dynamic body;
    try {
      body = res.body.isEmpty ? null : jsonDecode(res.body);
    } on FormatException {
      body = null;
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    if (body is Map<String, dynamic>) {
      throw ApiException(
        res.statusCode,
        body['code']?.toString() ?? 'unknown',
        body['message']?.toString() ?? 'Erro desconhecido',
      );
    }
    throw ApiException(res.statusCode, 'unknown', 'Erro desconhecido');
  }

  static Future<dynamic> get(String path, {Map<String, String>? query, bool auth = true}) async {
    final res = await http.get(_uri(path, query), headers: await _headers(auth: auth, json: false));
    return _decode(res);
  }

  static Future<dynamic> post(String path, {Object? body, bool auth = true}) async {
    final res = await http.post(_uri(path),
        headers: await _headers(auth: auth), body: jsonEncode(body ?? {}));
    return _decode(res);
  }

  static Future<dynamic> patch(String path, {Object? body}) async {
    final res = await http.patch(_uri(path),
        headers: await _headers(), body: jsonEncode(body ?? {}));
    return _decode(res);
  }

  static Future<dynamic> delete(String path) async {
    final res = await http.delete(_uri(path), headers: await _headers(json: false));
    return _decode(res);
  }

  static Future<dynamic> postMultipart(
    String path, {
    required Uint8List bytes,
    required String filename,
    String field = 'file',
  }) async {
    final request = http.MultipartRequest('POST', _uri(path));
    request.headers.addAll(await _headers(json: false));
    request.files.add(http.MultipartFile.fromBytes(field, bytes, filename: filename));
    final res = await http.Response.fromStream(await request.send());
    return _decode(res);
  }
}
