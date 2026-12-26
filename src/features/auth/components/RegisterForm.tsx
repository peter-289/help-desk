import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useApi } from '../../../api/context';
import { Button } from '../../../ui';
import { authCopy, fillTemplate } from '../copy';
import { apiErrorMessage } from '../errors';
import { registerSchema, type RegisterFormValues } from '../schemas';
import { AuthAlert } from './AuthAlert';
import { PasswordStrength } from './PasswordStrength';
import { TextField } from './TextField';

export function RegisterForm() {
  const api = useApi();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      displayName: '',
      email: '',
      department: '',
      password: '',
      confirmPassword: '',
    },
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const passwordValue = watch('password');

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await api.auth.register({
        displayName: values.displayName,
        email: values.email,
        department: values.department,
        password: values.password,
      });
      setRegisteredEmail(result.email);
    } catch (error) {
      setFormError(apiErrorMessage(error, authCopy.errors.generic));
    }
  });

  if (registeredEmail) {
    return (
      <section aria-labelledby="register-title" className="space-y-4">
        <h1 id="register-title" className="text-xl font-semibold text-primary">
          {authCopy.register.successTitle}
        </h1>
        <AuthAlert tone="success">
          {fillTemplate(authCopy.register.successDescription, { email: registeredEmail })}
        </AuthAlert>
        <p className="text-sm text-secondary">{authCopy.register.successHint}</p>
        <p className="text-sm text-secondary">
          {authCopy.register.signInPrompt}{' '}
          <Link to="/login" className="font-medium text-link hover:underline">
            {authCopy.register.signInLink}
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="register-title" className="space-y-5">
      <div className="space-y-1">
        <h1 id="register-title" className="text-xl font-semibold text-primary">
          {authCopy.register.title}
        </h1>
        <p className="text-sm text-secondary">{authCopy.register.description}</p>
      </div>

      {formError ? <AuthAlert tone="error">{formError}</AuthAlert> : null}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <TextField
          id="register-name"
          label={authCopy.register.displayNameLabel}
          autoComplete="name"
          placeholder={authCopy.register.displayNamePlaceholder}
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          id="register-email"
          label={authCopy.register.emailLabel}
          type="email"
          autoComplete="email"
          placeholder={authCopy.register.emailPlaceholder}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          id="register-department"
          label={authCopy.register.departmentLabel}
          autoComplete="organization"
          placeholder={authCopy.register.departmentPlaceholder}
          error={errors.department?.message}
          {...register('department')}
        />
        <TextField
          id="register-password"
          label={authCopy.register.passwordLabel}
          type="password"
          autoComplete="new-password"
          hint={authCopy.register.passwordHint}
          error={errors.password?.message}
          {...register('password')}
        />
        {passwordValue ? <PasswordStrength password={passwordValue} /> : null}
        <TextField
          id="register-confirm-password"
          label={authCopy.register.confirmPasswordLabel}
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" tone="brand" variant="solid" className="w-full" disabled={isSubmitting}>
          <UserPlus aria-hidden="true" className="mr-2 size-4" />
          {isSubmitting ? authCopy.register.submitting : authCopy.register.submit}
        </Button>
      </form>

      <p className="text-sm text-secondary">
        {authCopy.register.signInPrompt}{' '}
        <Link to="/login" className="font-medium text-link hover:underline">
          {authCopy.register.signInLink}
        </Link>
      </p>
    </section>
  );
}
