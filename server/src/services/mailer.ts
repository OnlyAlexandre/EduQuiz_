import nodemailer from 'nodemailer';

export async function enviarEmail(destinatario: string, assunto: string, texto: string): Promise<void> {
  if (!process.env.SMTP_HOST) {
    console.log(`[mailer] (SMTP não configurado) Para: ${destinatario} | ${assunto} | ${texto}`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? 'EduQuiz <no-reply@eduquiz.app>',
    to: destinatario,
    subject: assunto,
    text: texto,
  });
}
