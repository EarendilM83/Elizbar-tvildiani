(() => {
  const t = window.siteText;
  const profile = document.getElementById('dash-profile');

  function bind(form, save) {
    if (!form) return;
    const feedback = form.querySelector('[role=status]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const controls = form.querySelectorAll('button');
      const request = async (url, body, method = 'POST') => {
        const result = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (result.status === 401) {
          location.assign('/signin?next=' + encodeURIComponent(location.pathname + location.search));
          throw new Error();
        }
        if (!result.ok) {
          const data = await result.json();
          if (data.message) feedback.textContent = data.message;
          throw new Error();
        }
      };
      feedback.textContent = '';
      controls.forEach((button) => {
        button.disabled = true;
      });
      try {
        await save(request, feedback);
      } catch {
        feedback.textContent ||= t(
          'Couldn’t save changes. Refresh and try again.',
          'ცვლილებები ვერ შეინახა. განაახლეთ გვერდი და სცადეთ ხელახლა.'
        );
      } finally {
        controls.forEach((button) => {
          button.disabled = false;
        });
      }
    });
  }

  if (profile) {
    if (sessionStorage.getItem('profileSaved')) {
      profile.querySelector('[role=status]').textContent = t('Changes saved.', 'ცვლილებები შენახულია.');
      sessionStorage.removeItem('profileSaved');
    }
    bind(profile, async (request) => {
      await request(
        '/api/auth/profile',
        {
          name: profile.elements.name.value.trim(),
          newsletter: profile.elements.newsletter.checked,
          answers: Object.fromEntries([...profile.querySelectorAll('[name^=q_]')].map((input) =>
            [input.name.slice(2), input.type === 'checkbox' ? input.checked : input.value])),
        },
        'PATCH'
      );
      sessionStorage.setItem('profileSaved', '1');
      location.reload();
    });
    const password = document.getElementById('dash-password');
    bind(password, async (request, feedback) => {
      const { current, password: next, confirm } = password.elements;
      if (next.value !== confirm.value) {
        feedback.textContent = t('Passwords do not match.', 'პაროლები არ ემთხვევა.');
        throw new Error();
      }
      await request('/api/auth/password', { current: current.value, password: next.value });
      password.reset();
      feedback.textContent = t('Password changed.', 'პაროლი შეიცვალა.');
    });
    bind(document.getElementById('dash-reset'), async (request, feedback) => {
      await request('/api/auth/forgot', { email: profile.elements.email.value });
      feedback.textContent = t('Check your inbox for a reset link.', 'პაროლის აღსადგენად შეამოწმეთ ელფოსტა.');
    });
  }
})();
