"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendLoginEmail = sendLoginEmail;
async function sendLoginEmail(to, token) {
    const apiKey = process.env.SENDGRID_API_KEY;
    const fromEmail = process.env.AUTH_EMAIL_FROM;
    const replyTo = process.env.AUTH_EMAIL_REPLY_TO;
    if (!apiKey || !fromEmail || !replyTo) {
        throw new Error("Missing SendGrid email configuration");
    }
    const result = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            personalizations: [{ to: [{ email: to }] }],
            from: { email: fromEmail },
            reply_to: { email: replyTo },
            subject: "Seu código de acesso",
            content: [{
                    type: "text/plain",
                    value: `Use este token de acesso único no aplicativo. Ele expira em 10 minutos:\n\n${token}\n\nSe você não solicitou este acesso, ignore esta mensagem.`,
                }],
        }),
    });
    // SendGrid returns HTTP 202 when it accepts the message for delivery.
    if (result.status !== 202) {
        throw new Error(`Email provider returned HTTP ${result.status}`);
    }
}
