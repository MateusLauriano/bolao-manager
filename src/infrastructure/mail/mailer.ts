export type Mail = { to: string; subject: string; text: string; html: string };
export type Mailer = { send(message: Mail): Promise<void> };

export class MailFailure extends Error {
  constructor(readonly reason: 'authorization' | 'quota' | 'unavailable') {
    super('Mail delivery failed');
  }
}
