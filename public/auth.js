(() => {
  const form = document.querySelector('#auth-form');
  if (!form) return;
  const { mode, next } = form.dataset;
  const t = window.siteText;
  const alert = form.querySelector('[role="alert"]');
  const resend = form.querySelector('[data-resend]');
  const google = form.querySelector('[data-google]');
  const send = form.querySelector('[type="submit"]');

  function error(message) {
    alert.textContent = message;
    alert.hidden = false;
    alert.scrollIntoView({ block: 'nearest' });
  }

  form.querySelectorAll('[aria-controls]').forEach((button) =>
    button.addEventListener('click', () => {
      const field = document.getElementById(button.getAttribute('aria-controls'));
      field.type = field.type === 'password' ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(field.type === 'text'));
    })
  );

  google?.addEventListener('click', () => {
    if (google.dataset.google !== 'yes') {
      return error(
        t(
          'Google sign-in is unavailable. Please continue with email.',
          'Google-ით შესვლა მიუწვდომელია. გამოიყენეთ ელფოსტა.'
        )
      );
    }
    const params = new URLSearchParams({ next });
    if (form.elements.newsletter?.checked) params.set('newsletter', '1');
    location.assign('/api/auth/google?' + params);
  });

  function result(title, text) {
    form.hidden = true;
    const panel = document.querySelector('.auth-result');
    document.querySelector('.auth-caption').hidden = true;
    document.querySelector('.auth-box h1').hidden = true;
    panel.querySelector('h2').textContent = title;
    panel.querySelector('p').textContent = text;
    panel.hidden = false;
    panel.focus();
  }

  async function submit(action) {
    if (send.disabled) return;
    alert.hidden = true;
    if (resend) resend.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    if (action === 'reset' && data.password !== data.confirm)
      return error(t('Passwords do not match.', 'პაროლები არ ემთხვევა.'));
    delete data.confirm;
    if (action === 'resend-verification') delete data.password;
    data.newsletter = Boolean(form.elements.newsletter?.checked);
    data.remember = Boolean(form.elements.remember?.checked);
    data.answers = {};
    for (const name of Object.keys(data))
      if (name.startsWith('q_')) {
        data.answers[name.slice(2)] = data[name];
        delete data[name];
      }
    data.next = next;
    send.disabled = true;
    if (google) google.disabled = true;
    try {
      const api = action === 'unsubscribe' ? 'newsletter' : 'auth';
      const response = await fetch('/api/' + api + '/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await response.json();
      if (!response.ok) {
        if (resend && body.error === 'email_not_verified') resend.hidden = false;
        if (!body.message) throw new Error();
        if (body.field) document.getElementById('q_' + body.field)?.focus();
        return error(body.message);
      }
      if (action === 'unsubscribe')
        return result(
          t('You’re unsubscribed', 'გამოწერა გაუქმებულია'),
          t(
            'You’ll still get important messages about your webinars.',
            'თქვენი ვებინარების შესახებ მნიშვნელოვან წერილებს კვლავ მიიღებთ.'
          )
        );
      if (action === 'forgot' || action === 'resend-verification' || body.needsVerification) {
        return result(
          t('Check your inbox', 'შეამოწმეთ ელფოსტა'),
          action === 'forgot'
            ? t(
                'If an account exists for this email, you’ll receive a reset link. It works for one hour.',
                'თუ ამ ელფოსტით ანგარიში არსებობს, მიიღებთ პაროლის აღდგენის ბმულს. ის მოქმედებს ერთი საათის განმავლობაში.'
              )
            : t(
                'Open the confirmation link sent to {email} within 24 hours to continue.',
                'გასაგრძელებლად გახსენით მისამართზე {email} გამოგზავნილი ბმული 24 საათის განმავლობაში.',
                { email: data.email }
              )
        );
      }
      location.assign(body.next || '/account');
    } catch {
      error(t('Something went wrong. Please try again.', 'მოხდა შეცდომა. სცადეთ ხელახლა.'));
    } finally {
      send.disabled = false;
      if (google) google.disabled = false;
    }
  }

  resend?.addEventListener('click', () => {
    if (form.elements.email.reportValidity()) submit('resend-verification');
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit(mode);
  });
})();
