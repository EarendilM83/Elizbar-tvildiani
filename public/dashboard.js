(() => {
  const t = (en, ka) => (document.documentElement.lang === 'ka' ? ka : en);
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
          if (data.message && !form.dataset.review) feedback.textContent = data.message;
          throw new Error();
        }
      };
      feedback.textContent = '';
      controls.forEach((button) => {
        button.disabled = true;
      });
      try {
        await save(request, feedback, event.submitter);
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
        },
        'PATCH'
      );
      sessionStorage.setItem('profileSaved', '1');
      location.reload();
    });
    bind(document.getElementById('dash-reset'), async (request, feedback) => {
      await request('/api/auth/forgot', { email: profile.elements.email.value });
      feedback.textContent = t('Check your inbox for a reset link.', 'პაროლის აღსადგენად შეამოწმეთ ელფოსტა.');
    });
  }

  document.querySelectorAll('[data-event]').forEach((row) => {
    const select = row.querySelector('select');
    const picker = row.querySelector('.dash-picker');
    const feedback = row.querySelector('[role=status]');
    let dismiss;
    select.addEventListener('change', async () => {
      clearTimeout(dismiss);
      const hadFocus = document.activeElement === select;
      const previous = picker.dataset.value;
      picker.dataset.value = select.value;
      select.disabled = true;
      feedback.textContent = t('Saving…', 'ინახება…');
      try {
        const result = await fetch('/admin/events/' + encodeURIComponent(row.dataset.event), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ highlight: select.value }),
        });
        if (result.status === 401) return location.assign('/signin?next=/admin/events');
        if (!result.ok) throw new Error();
        feedback.textContent = t('Saved', 'შენახულია');
        dismiss = setTimeout(() => { feedback.textContent = ''; }, 2500);
      } catch {
        select.value = picker.dataset.value = previous;
        feedback.textContent = t('Couldn’t save. Try again.', 'ვერ შეინახა. სცადეთ ხელახლა.');
      } finally {
        select.disabled = false;
        if (hadFocus && document.activeElement === document.body) select.focus({ preventScroll: true });
      }
    });
  });

  document.querySelectorAll('[data-review]').forEach((form) => {
    bind(form, async (request, feedback, submitter) => {
      const message =
        submitter.value === 'mark-paid'
          ? t(
              'Have you verified the sender, recipient and transfer amount? Confirming grants access and sends a receipt.',
              'გადაამოწმეთ გამგზავნი, მიმღები და თანხა? დადასტურების შემდეგ მომხმარებელი მიიღებს წვდომას და ქვითარს.'
            )
          : t('Cancel this order?', 'გავაუქმოთ შეკვეთა?');
      if (!confirm(message)) return;
      await request('/api/admin/orders/' + encodeURIComponent(form.dataset.review) + '/' + submitter.value, {});
      location.reload();
    });
  });
})();
