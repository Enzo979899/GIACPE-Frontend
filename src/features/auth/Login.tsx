import type { FormEvent } from 'react';
import type { Credentials } from './session.ts';

export function Login({ onSignIn, busy }: { onSignIn: (credentials: Credentials) => void; busy: boolean }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const credentials = { email: String(data.get('email')), password: String(data.get('password')) };
    (form.elements.namedItem('password') as HTMLInputElement).value = '';
    onSignIn(credentials);
  }

  return (
    <section>
      <h2>Iniciar sesión</h2>
      <form onSubmit={submit}>
        <label>Correo electrónico <input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña <input name="password" type="password" autoComplete="current-password" required /></label>
        <button disabled={busy}>Entrar</button>
      </form>
    </section>
  );
}
