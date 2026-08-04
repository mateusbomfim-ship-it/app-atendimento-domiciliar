/** O e-mail ja pertence a outra conta. Colisao no indice profissional_email_unico. */
export class EmailJaCadastrado extends Error {
  constructor() {
    super("e-mail ja cadastrado");
    this.name = "EmailJaCadastrado";
  }
}
