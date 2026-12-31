import { Button } from '../../shared/ui/Button.tsx';
import { Field } from '../../shared/ui/Field.tsx';
import { Panel } from '../../shared/ui/Panel.tsx';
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
    <Panel>
      <h2>Iniciar sesión</h2>
      <form onSubmit={submit}>
        <Field label="Correo electrónico">
          <input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Contraseña">
          <input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={busy}>Entrar</Button>
      </form>
    </Panel>
  );
}
