import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'dart:io';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'api_client.dart';

class UserService {
  final String uid;
  String name;
  String? username;
  String? email;
  String? photoURL;
  String? telefone; // ← NOVO
  DateTime? createdAt;
  int xp;
  String? course;
  String? vestibular;
  int totalSeguidores;
  int totalSeguindo;
  DateTime? ultimaStreak;
  int streak;
  int totalQuestoesRespondidas;
  int totalAcertos;
  int totalSegundosEstudados;

  UserService({
    required this.uid,
    required this.name,
    this.username,
    this.email,
    this.photoURL,
    this.telefone,
    this.createdAt,
    this.course,
    this.vestibular,
    this.totalSeguidores = 0,
    this.totalSeguindo = 0,
    this.xp = 0,
    this.ultimaStreak,
    this.streak = 0,
    this.totalQuestoesRespondidas = 0,
    this.totalAcertos = 0,
    this.totalSegundosEstudados = 0,
  });

  // ── Auth / Criação ───────────────────────────────────────────────

  static Future<void> syncUserAfterAuth(User user, String nome) async {
    await ApiClient.post('/auth/sync', body: {'nome': nome});
  }

  // ── Leitura ──────────────────────────────────────────────────────

  static Future<UserService?> getUsuario() async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return null;
    return getUsuarioPorUid(uid);
  }

  static Future<UserService?> getUsuarioPorUid(String uid) async {
    if (uid.isEmpty) return null;

    final doc = await FirebaseFirestore.instance
        .collection('usuarios')
        .doc(uid)
        .get();

    if (!doc.exists) return null;
    return _fromMap(doc.data()!);
  }

  static UserService _fromMap(Map<String, dynamic> data) {
    return UserService(
      uid: data['uid'],
      name: data['name'] ?? '',
      username: data['username'],
      email: data['email'],
      photoURL: data['photoURL'],
      telefone: data['telefone'],
      createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
      ultimaStreak: (data['ultimaStreak'] as Timestamp?)?.toDate(),
      xp: data['xp'] ?? 0,
      streak: data['streak'] ?? 0,
      course: data['course'],
      vestibular: data['vestibular'],
      totalSeguidores: data['totalSeguidores'] ?? 0,
      totalSeguindo: data['totalSeguindo'] ?? 0,
      totalQuestoesRespondidas: data['totalQuestoesRespondidas'] ?? 0,
      totalAcertos: data['totalAcertos'] ?? 0,
      totalSegundosEstudados: data['totalSegundosEstudados'] ?? 0,
    );
  }

  // ── Atualização de Perfil ────────────────────────────────────────

  /// Atualiza nome, email e telefone de uma só vez
  static Future<void> updatePerfilUsuario({
    required String nome,
    required String email,
    String? telefone,
  }) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;

    final updates = <String, dynamic>{
      'name': nome,
      'email': email,
    };

    if (telefone != null) {
      updates['telefone'] = telefone.isEmpty ? null : telefone;
    }

    await FirebaseFirestore.instance
        .collection('usuarios')
        .doc(uid)
        .update(updates);

    // Atualiza o email no Firebase Auth também
    try {
      await FirebaseAuth.instance.currentUser?.verifyBeforeUpdateEmail(email);
    } catch (_) {
      // ignora se o email for o mesmo
    }
  }

  /// Mantido para compatibilidade com código existente
  static Future<void> updateEmailNomeUsuario(String email, String nome) async {
    await updatePerfilUsuario(nome: nome, email: email);
  }

  static Future<void> updateCursoEVestibular(
      String course, String vestibular) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;

    await FirebaseFirestore.instance
        .collection('usuarios')
        .doc(uid)
        .update({'course': course, 'vestibular': vestibular});
  }

  // ── Foto de Perfil ───────────────────────────────────────────────

  static Future<String?> updateImagemUsuario(
      String uid, XFile imageFile) async {
    try {
      final user = FirebaseAuth.instance.currentUser;
      if (user == null || user.uid != uid) {
        throw Exception('Usuário não autenticado');
      }

      final ref = FirebaseStorage.instance
          .ref()
          .child('photoURL/$uid.jpg');

      final Uint8List imageBytes = await imageFile.readAsBytes();

      final uploadTask = ref.putData(
        imageBytes,
        SettableMetadata(contentType: 'image/jpeg'),
      );

      final snapshot = await uploadTask;
      final downloadUrl = await snapshot.ref.getDownloadURL();

      await FirebaseFirestore.instance
          .collection('usuarios')
          .doc(uid)
          .update({'photoURL': downloadUrl});

      // Atualiza o photoURL no Firebase Auth
      await user.updatePhotoURL(downloadUrl);

      return downloadUrl;
    } catch (e) {
      debugPrint('Erro no upload da foto: $e');
      return null;
    }
  }

  // ── Social ───────────────────────────────────────────────────────

  static Future<void> seguir(String uidDestino) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;

    final users = FirebaseFirestore.instance.collection('usuarios');
    final seguindoRef =
        users.doc(uid).collection('seguindo').doc(uidDestino);
    final seguidoresRef =
        users.doc(uidDestino).collection('seguidores').doc(uid);

    await FirebaseFirestore.instance.runTransaction((transaction) async {
      transaction.set(seguindoRef, {'seguidoEm': Timestamp.now()});
      transaction.set(seguidoresRef, {'seguidoEm': Timestamp.now()});
    });

    await users
        .doc(uidDestino)
        .update({'totalSeguidores': FieldValue.increment(1)});
    await users
        .doc(uid)
        .update({'totalSeguindo': FieldValue.increment(1)});
  }

  static Future<void> deixarDeSeguir(String uidDestino) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;

    final users = FirebaseFirestore.instance.collection('usuarios');
    final seguindoRef =
        users.doc(uid).collection('seguindo').doc(uidDestino);
    final seguidoresRef =
        users.doc(uidDestino).collection('seguidores').doc(uid);

    await FirebaseFirestore.instance.runTransaction((transaction) async {
      transaction.delete(seguindoRef);
      transaction.delete(seguidoresRef);
    });

    await users
        .doc(uidDestino)
        .update({'totalSeguidores': FieldValue.increment(-1)});
    await users
        .doc(uid)
        .update({'totalSeguindo': FieldValue.increment(-1)});
  }

  static Future<bool> isSeguindo(String uidDestino) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return false;

    final doc = await FirebaseFirestore.instance
        .collection('usuarios')
        .doc(uid)
        .collection('seguindo')
        .doc(uidDestino)
        .get();

    return doc.exists;
  }

  static Future<List<UserService>> getSeguidores(String uidUsuario) async {
    final users = FirebaseFirestore.instance.collection('usuarios');
    final querySnapshot =
        await users.doc(uidUsuario).collection('seguidores').get();

    final List<UserService> seguidores = [];

    for (var doc in querySnapshot.docs) {
      final user = await getUsuarioPorUid(doc.id);
      if (user != null) seguidores.add(user);
    }

    return seguidores;
  }

  static Future<String?> getUsernamePorUid(String uid) async {
    if (uid.isEmpty) return null;

    final doc = await FirebaseFirestore.instance
        .collection('usuarios')
        .doc(uid)
        .get();

    if (!doc.exists) return null;
    return doc.data()?['username'];
  }

  // ── Streak ───────────────────────────────────────────────────────

  static Future<void> atualizarStreak() async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return;

    final users = FirebaseFirestore.instance.collection('usuarios');
    final doc = await users.doc(uid).get();
    final data = doc.data()!;

    int streakAtual = data['streak'] ?? 0;
    final last = (data['ultimaStreak'] as Timestamp?)?.toDate();
    final todayDate = DateTime.now();
    final today = DateTime(todayDate.year, todayDate.month, todayDate.day);

    bool deveAtualizar = false;

    if (last == null) {
      streakAtual = 1;
      deveAtualizar = true;
    } else {
      final lastDate = DateTime(last.year, last.month, last.day);
      final diff = today.difference(lastDate).inDays;

      if (diff == 1) {
        streakAtual++;
        deveAtualizar = true;
      } else if (diff > 1) {
        streakAtual = 1;
        deveAtualizar = true;
      }
    }

    if (deveAtualizar) {
      await users.doc(uid).update({
        'streak': streakAtual,
        'ultimaStreak': Timestamp.now(),
      });
    }
  }
}