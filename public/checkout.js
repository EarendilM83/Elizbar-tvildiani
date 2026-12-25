(() => {
  const lang = document.documentElement.lang;
  const t = window.siteText;
  const feedback = document.querySelector('.pay-page [role=alert]');
  const error = (code, message) => {
    feedback.textContent = message ||
      {
        invalid_selection: t('Please select at least one webinar.', 'აირჩიე მინიმუმ ერთი ვებინარი.'),
        already_enrolled: t(
          'You already have access. Open My webinars.',
          'უკვე გაქვს წვდომა. გახსენი ჩემი ვებინარები.'
        ),
        awaiting_confirmation: t(
          'A payment is in review. Check your purchase history before trying again.',
          'გადახდა მოწმდება. თავიდან ცდამდე ნახე შესყიდვების ისტორია.'
        ),
        invalid_tx: t('Enter a valid transaction hash.', 'ჩაწერე ტრანზაქციის სწორი ჰეში.'),
        duplicate_tx: t('This hash has already been submitted.', 'ეს ჰეში უკვე გამოგზავნილია.'),
        too_many_tries: t('Please wait before trying again.', 'ცოტა ხანში სცადე ხელახლა.'),
        newsletter: t(
          'Couldn’t subscribe. Try again or uncheck the newsletter option.',
          'გამოწერა ვერ მოხერხდა. სცადე თავიდან ან მოხსენი გამოწერის მონიშვნა.'
        ),
      }[code] ||
      t(
        'We couldn’t confirm your request. Check your purchase history before trying again.',
        'მოთხოვნა ვერ დადასტურდა. ხელახლა ცდამდე გადაამოწმე შესყიდვების ისტორია.'
      );
  };
  async function request(url, payload, method = 'POST') {
    const res = await fetch(
      url,
      payload ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}
    );
    if (res.status === 401) {
      location.assign('/signin?next=' + encodeURIComponent(location.pathname + location.search));
      throw Error('signin_required');
    }
    const result = res.status === 204 ? {} : await res.json();
    if (!res.ok) throw Object.assign(Error(result.error), { field: result.field, detail: result.field && result.message });
    return result;
  }
  const form = document.querySelector('#selection');
  if (form) {
    const groups = [...form.querySelectorAll('.pick-group')];
    const submit = form.querySelector('[type=submit]');
    const signedIn = form.dataset.user === 'yes';
    const selected = () => [...form.querySelectorAll('[name=session]:checked:enabled')];
    const ids = () => selected().map((input) => input.value);
    const next = () => '/checkout?ids=' + ids().join(',') + '&provider=' + form.provider.value;
    const previous = new URLSearchParams(location.search).get('provider');
    if ([...form.querySelectorAll('[name=provider]:enabled')].some((input) => input.value === previous))
      form.provider.value = previous;
    let timer;
    function saveReminder() {
      if (form.dataset.subscribed === 'true' && ids().length) {
        return request('/checkout/reminder', { ids: ids() }).catch(() => {});
      }
    }
    function update(e) {
      if (e?.type === 'pageshow') form.inert = false;
      feedback.textContent = '';
      for (const group of groups) {
        const all = group.querySelector('[data-all]');
        if (!all) continue;
        const items = [...group.querySelectorAll('[name=session]:enabled')];
        if (e?.target === all) items.forEach((input) => (input.checked = all.checked));
        all.checked = items.length > 0 && items.every((input) => input.checked);
        all.disabled = !items.length;
        all.indeterminate = !all.checked && items.some((input) => input.checked);
      }
      const items = selected();
      const cents = items.reduce((sum, input) => sum + Number(input.dataset.cents), 0);
      form.querySelector('[data-count]').textContent = items.length;
      form.querySelector('[data-total]').textContent = '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
      form.querySelector('[data-manual]').hidden = form.provider.value !== 'usdt_bep20';
      submit.disabled = !items.length || !form.provider.value;
      if (!signedIn) {
        const create = form.querySelector('[data-create]');
        create.hidden = !items.length;
        document
          .querySelectorAll('a[href^="/signup"]')
          .forEach((a) => (a.href = '/signup?next=' + encodeURIComponent(next())));
        document.querySelector('.nav-login').href = '/signin?next=' + encodeURIComponent(next());
      }
      if (items.length) {
        history.replaceState(null, '', next());
        document.querySelectorAll('.language a').forEach((a) => (a.href = next() + '&lang=' + a.lang));
      }
      clearTimeout(timer);
      timer = setTimeout(saveReminder, 600);
    }
    form.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!signedIn) return location.assign('/signin?next=' + encodeURIComponent(next()));
      const answers = {};
      for (const input of form.querySelectorAll('[name^=q_]'))
        answers[input.name.slice(2)] = input.type === 'checkbox' ? input.checked : input.value;
      const payload = { sessionIds: ids(), provider: form.provider.value, lang, answers };
      submit.disabled = true;
      form.inert = true;
      feedback.textContent = '';
      try {
        const name = form.elements.name?.value.trim();
        if (name && name !== form.elements.name.defaultValue) await request('/api/auth/profile', { name }, 'PATCH');
        if (form.elements.newsletter?.checked) {
          try {
            await request('/api/auth/profile', { newsletter: true }, 'PATCH');
          } catch {
            throw Error('newsletter');
          }
          form.dataset.subscribed = 'true';
          await saveReminder();
        }
        const { order, redirectUrl } = await request('/api/orders', payload);
        location.assign(redirectUrl || '/success?order=' + encodeURIComponent(order.id));
      } catch (err) {
        error(err.message, err.detail);
        form.inert = false;
        submit.disabled = false;
        if (err.field) document.getElementById('q_' + err.field)?.focus();
      }
    });
    update();
  }

  const receipt = document.querySelector('[data-order]');
  if (!receipt) return;
  const url = '/api/orders/' + encodeURIComponent(receipt.dataset.order);
  const state = receipt.querySelector('[data-state]'),
    note = receipt.querySelector('[data-note]');
  const transaction = receipt.querySelector('#transaction'),
    action = receipt.querySelector('[data-action]');
  function link(label, href) {
    action.textContent = label;
    action.href = href;
    action.hidden = false;
  }
  function display({ order, crypto, redirectUrl }) {
    const { status, sessionIds } = order;
    state.textContent = {
      paid: t('You’re enrolled', 'რეგისტრაცია დასრულდა'),
      pending: t('Payment pending', 'გადახდის მოლოდინში'),
      awaiting_confirmation: t('Transfer in review', 'გადარიცხვა მოწმდება'),
      failed: t('Payment failed', 'გადახდა ვერ მოხერხდა'),
      cancelled: t('Order cancelled', 'შეკვეთა გაუქმებულია'),
    }[status];
    transaction.hidden = true;
    action.hidden = true;
    if (status === 'paid') {
      note.textContent = t(
        'Your webinars are available in your account.',
        'ვებინარები უკვე ხელმისაწვდომია შენს ანგარიშში.'
      );
      link(t('My webinars', 'ჩემი ვებინარები'), '/account');
    } else if (status === 'awaiting_confirmation') {
      note.textContent = t(
        'Your transaction was submitted. Please don’t send another payment. We’ll email you once the transfer is verified.',
        'გადარიცხვა მოწმდება. განმეორებით ნუ გადაიხდი. დადასტურების შემდეგ ელფოსტაზე მოგწერთ.'
      );
    } else if (crypto) {
      state.textContent = t('Transfer ', 'გადარიცხე ') + crypto.amount + ' USDT';
      transaction.hidden = false;
      receipt.querySelector('[data-address]').textContent = crypto.address;
      receipt.querySelector('[data-qr]').src = crypto.qrDataUrl;
    } else if (status === 'pending') {
      note.textContent = t(
        'If you already paid, wait for confirmation. Do not send a second payment.',
        'თუ უკვე გადაიხადე, დაელოდე დადასტურებას. მეორედ ნუ გადაიხდი.'
      );
      if (redirectUrl) link(t('Continue payment', 'გადახდის გაგრძელება'), redirectUrl);
      else if (sessionIds.length)
        link(t('Review selection', 'არჩევანის ნახვა'), '/checkout?ids=' + sessionIds.join(','));
    } else if (sessionIds.length)
      link(t('Return to checkout', 'გადახდაზე დაბრუნება'), '/checkout?ids=' + sessionIds.join(','));
  }
  receipt.querySelector('[data-copy]').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(receipt.querySelector('[data-address]').textContent);
      button.textContent = t('Copied', 'კოპირებულია');
    } catch {
      feedback.textContent = t('Select and copy the address manually.', 'მისამართი ხელით დააკოპირე.');
    }
  });
  transaction.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = transaction.querySelector('[type=submit]');
    feedback.textContent = '';
    submit.disabled = true;
    try {
      display(await request(url + '/crypto-tx', { txHash: transaction.elements.hash.value.trim() }));
    } catch (err) {
      error(err.message);
      submit.disabled = false;
    }
  });
  request(url)
    .then(display)
    .catch((err) => {
      state.textContent = '';
      error(err.message);
    });
})();
