<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { requestOtp, verifyOtp } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n';
  import { imgFallback } from '$lib/image';
  import Icon from '$lib/components/Icon.svelte';
  import Logo from '$lib/components/Logo.svelte';

  let step = $state<1 | 2>(1);
  let phoneLocal = $state('');
  let name = $state('');
  let role = $state<'customer' | 'homeowner'>('customer');
  let code = $state(['', '', '', '', '', '']);
  let devCode = $state('');
  let error = $state('');
  let busy = $state(false);

  let otpInputs: HTMLInputElement[] = [];

  const phone = $derived(`+880${phoneLocal.replace(/\D/g, '')}`);

  const demoAccounts: {
    label: string;
    phone: string;
    role: 'customer' | 'homeowner' | 'admin';
  }[] = [
    { label: 'Customer', phone: '+8801700000001', role: 'customer' },
    { label: 'Homeowner', phone: '+8801700000002', role: 'homeowner' },
    { label: 'Admin', phone: '+8801700000003', role: 'admin' }
  ];

  function fillDemo(account: (typeof demoAccounts)[number]) {
    phoneLocal = account.phone.slice(4); // strip +880
    if (account.role !== 'admin') role = account.role;
    error = '';
  }

  async function sendOtp() {
    error = '';
    const digits = phoneLocal.replace(/\D/g, '');
    if (!/^\d{10}$/.test(digits)) {
      error = 'Enter a valid 10-digit mobile number after +880.';
      return;
    }
    busy = true;
    try {
      const res = await requestOtp(phone);
      devCode = res.dev_code ?? '';
      step = 2;
      code = ['', '', '', '', '', ''];
      await tick();
      otpInputs[0]?.focus();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not send the code.';
    } finally {
      busy = false;
    }
  }

  function onOtpInput(index: number, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const val = input.value.replace(/\D/g, '').slice(-1);
    code[index] = val;
    input.value = val;
    if (val && index < 5) otpInputs[index + 1]?.focus();
  }

  function onOtpKeydown(index: number, e: KeyboardEvent) {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      otpInputs[index - 1]?.focus();
    }
  }

  async function verify() {
    error = '';
    const fullCode = code.join('');
    if (!/^\d{6}$/.test(fullCode)) {
      error = 'Enter the 6-digit code sent to your phone.';
      return;
    }
    busy = true;
    try {
      const res = await verifyOtp(phone, fullCode, name.trim() || undefined, role);
      auth.login(res);
      const target = res.user.roles.includes('admin')
        ? '/admin'
        : res.user.roles.includes('homeowner')
          ? '/owner'
          : '/dashboard';
      await goto(target);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Verification failed.';
    } finally {
      busy = false;
    }
  }

  function signOut() {
    auth.logout();
  }
</script>

<svelte:head>
  <title>Sign in — Kuthuri</title>
</svelte:head>

<div class="container page">
  <div class="split">
    <!-- Brand panel (desktop) -->
    <aside class="panel-green brand-panel">
      <span class="arch-deco deco-1"></span>
      <span class="arch-deco deco-2"></span>
      <span class="arch-deco deco-3"></span>

      <div class="brand-top">
        <Logo light size={40} />
      </div>

      <div class="brand-media">
        <div class="arch-photo">
          <img
            src="https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80"
            alt="A warm, sunlit Dhaka apartment living room with plants and teak furniture"
            loading="eager"
            {@attach imgFallback}
          />
        </div>
      </div>

      <div class="brand-bottom">
        <h1>Your next home is waiting</h1>
        <div class="brand-points">
          <span><Icon name="shield" size={18} /> Verified homeowners</span>
          <span><Icon name="key" size={18} /> No hidden broker fee</span>
        </div>
      </div>
    </aside>

    <!-- Auth card -->
    <main class="auth-side">
      <div class="card auth-card">
        <div class="auth-head">
          <span class="auth-logo"><Logo size={32} /></span>
          <h2>{$t('auth.welcome')}</h2>
          <p>{$t('auth.subtitle')}</p>
        </div>

        {#if auth.isAuthenticated && auth.user}
          <div class="signed-in">
            <p class="muted">You are signed in as</p>
            <p class="signed-in-name">{auth.user.name} · {auth.user.phone}</p>
            <div class="signed-in-actions">
              <a href={auth.dashboardPath} class="btn btn-primary">{$t('auth.dashboard')}</a>
              <button type="button" class="btn btn-ghost" onclick={signOut}>{$t('auth.signout')}</button>
            </div>
          </div>
        {/if}

        {#if step === 1}
          <form
            class="auth-form"
            onsubmit={(e) => {
              e.preventDefault();
              sendOtp();
            }}
          >
            <div class="field">
              <label class="label" for="phone">{$t('auth.mobile')}</label>
              <div class="phone-input">
                <span class="phone-prefix">+880</span>
                <input
                  id="phone"
                  class="input bare"
                  type="tel"
                  inputmode="numeric"
                  placeholder="1XXX-XXXXXX"
                  bind:value={phoneLocal}
                />
              </div>
            </div>

            <div class="field">
              <label class="label" for="name">{$t('auth.name')}</label>
              <input
                id="name"
                class="input"
                type="text"
                placeholder="Your full name"
                bind:value={name}
              />
            </div>

            <div class="field">
              <span class="label">{$t('auth.role')}</span>
              <div class="role-toggle" role="group" aria-label="Account type">
                <button
                  type="button"
                  class={role === 'customer' ? 'active' : ''}
                  onclick={() => (role = 'customer')}>{$t('auth.renter')}</button
                >
                <button
                  type="button"
                  class={role === 'homeowner' ? 'active' : ''}
                  onclick={() => (role = 'homeowner')}>{$t('auth.homeowner')}</button
                >
              </div>
            </div>

            {#if error}
              <p class="form-error">{error}</p>
            {/if}

            <button type="submit" class="btn btn-accent btn-block" disabled={busy}>
              {busy ? $t('auth.sending') : $t('auth.sendOtp')}
              <Icon name="arrow" size={18} />
            </button>
          </form>

          <div class="divider-row"><span>{$t('auth.demo')}</span></div>
          <div class="demo-accounts">
            {#each demoAccounts as account (account.phone)}
              <button
                type="button"
                class="demo-account"
                onclick={() => fillDemo(account)}
                title="Fill {account.phone}"
              >
                <span class="demo-account-label">
                  {account.role === 'customer' ? $t('auth.customer') : account.role === 'homeowner' ? $t('auth.homeowner') : 'Admin'}
                </span>
                <span class="demo-account-phone">{account.phone}</span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="otp-step">
            <div class="otp-head">
              <p>
                <Icon name="shield" size={16} />
                Code sent to {phone}
              </p>
              <button type="button" class="change-link" onclick={() => (step = 1)}>
                Change
              </button>
            </div>

            {#if devCode}
              <p class="demo-pill dev-hint">Demo code: {devCode}</p>
            {/if}

            <div class="otp-boxes">
              {#each code as _, i (i)}
                <input
                  bind:this={otpInputs[i]}
                  class="otp-box"
                  type="text"
                  inputmode="numeric"
                  maxlength="1"
                  aria-label="Digit {i + 1}"
                  value={code[i]}
                  oninput={(e) => onOtpInput(i, e)}
                  onkeydown={(e) => onOtpKeydown(i, e)}
                />
              {/each}
            </div>

            {#if error}
              <p class="form-error">{error}</p>
            {/if}

            <button
              type="button"
              class="btn btn-accent btn-block"
              onclick={verify}
              disabled={busy}
            >
              {busy ? $t('auth.verifying') : $t('auth.verify')}
            </button>
          </div>
        {/if}
      </div>
    </main>
  </div>
</div>

<style>
  .page {
    padding-top: 32px;
    padding-bottom: 32px;
  }

  .split {
    display: grid;
    grid-template-columns: 46% 54%;
    border-radius: var(--radius-panel);
    overflow: hidden;
    box-shadow: var(--shadow);
    min-height: 640px;
  }

  .brand-panel {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 44px;
    border-radius: 0;
  }

  .deco-1 {
    width: 300px;
    height: 400px;
    top: -100px;
    right: -80px;
    background: rgba(255, 255, 255, 0.04);
  }

  .deco-2 {
    width: 260px;
    height: 340px;
    bottom: -110px;
    left: -70px;
    background: rgba(8, 56, 42, 0.35);
    border-color: rgba(255, 255, 255, 0.08);
  }

  .deco-3 {
    width: 90px;
    height: 130px;
    top: 38%;
    right: 30px;
  }

  .brand-top {
    position: relative;
  }

  .brand-media {
    position: relative;
    display: flex;
    justify-content: center;
    margin: 32px 0;
  }

  .arch-photo {
    width: 100%;
    max-width: 300px;
    aspect-ratio: 4 / 5;
    border-radius: 9999px 9999px 20px 20px;
    overflow: hidden;
    border: 4px solid rgba(255, 255, 255, 0.15);
    box-shadow: var(--shadow);
  }

  .arch-photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .brand-bottom {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .brand-bottom h1 {
    font-size: 32px;
    font-weight: 700;
    color: #ffffff;
    line-height: 1.25;
  }

  .brand-points {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 24px;
    font-size: 14px;
    font-weight: 500;
    color: var(--tint);
  }

  .brand-points span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .brand-points :global(svg) {
    color: var(--accent);
  }

  .auth-side {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--sand);
    padding: 40px 32px;
  }

  .auth-card {
    width: 100%;
    max-width: 440px;
    padding: 36px;
  }

  .auth-head {
    margin-bottom: 24px;
  }

  .auth-logo {
    display: none;
    margin-bottom: 16px;
  }

  .auth-head h2 {
    font-size: 24px;
    color: var(--primary);
    margin-bottom: 6px;
  }

  .auth-head p {
    font-size: 14px;
    color: var(--secondary);
  }

  .signed-in {
    background: var(--tint);
    border-radius: var(--radius-control);
    padding: 16px;
    margin-bottom: 20px;
  }

  .signed-in-name {
    font-weight: 700;
    color: var(--primary);
    margin: 2px 0 12px;
  }

  .signed-in-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .phone-input {
    display: flex;
    align-items: stretch;
    border: 1.5px solid var(--border);
    border-radius: var(--radius-control);
    overflow: hidden;
    background: var(--card);
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .phone-input:focus-within {
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(14, 77, 58, 0.12);
  }

  .phone-prefix {
    display: inline-flex;
    align-items: center;
    padding: 0 14px;
    background: var(--canvas);
    border-right: 1.5px solid var(--border);
    font-weight: 700;
    font-size: 14px;
    color: var(--primary);
    user-select: none;
  }

  .input.bare {
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  .input.bare:focus {
    box-shadow: none;
  }

  .role-toggle {
    display: flex;
    gap: 4px;
    background: var(--canvas);
    border-radius: 9999px;
    padding: 4px;
  }

  .role-toggle button {
    flex: 1;
    border: none;
    background: transparent;
    border-radius: 9999px;
    padding: 9px 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--secondary);
  }

  .role-toggle button.active {
    background: var(--primary);
    color: var(--on-primary);
  }

  .form-error {
    font-size: 13px;
    color: #ba1a1a;
  }

  .divider-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 24px 0 14px;
    color: var(--secondary);
    font-size: 12px;
    font-weight: 500;
  }

  .divider-row::before,
  .divider-row::after {
    content: '';
    flex: 1;
    border-top: 1px solid var(--border);
  }

  .demo-accounts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .demo-account {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 1.5px solid var(--border);
    background: var(--canvas);
    border-radius: var(--radius-control);
    padding: 10px 16px;
    text-align: left;
    transition:
      border-color 0.15s ease,
      background 0.15s ease;
  }

  .demo-account:hover {
    border-color: var(--primary);
    background: var(--tint);
  }

  .demo-account-label {
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }

  .demo-account-phone {
    font-family: var(--font-label);
    font-size: 13px;
    color: var(--secondary);
  }

  .otp-step {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .otp-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .otp-head p {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--primary);
  }

  .change-link {
    border: none;
    background: none;
    font-size: 13px;
    font-weight: 600;
    color: var(--terracotta);
    padding: 4px;
  }

  .change-link:hover {
    text-decoration: underline;
  }

  .dev-hint {
    align-self: flex-start;
  }

  .otp-boxes {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
  }

  .otp-box {
    width: 100%;
    height: 52px;
    text-align: center;
    font-size: 20px;
    font-weight: 700;
    color: var(--primary);
    background: var(--card);
    border: 1.5px solid var(--primary);
    border-radius: 12px;
    outline: none;
  }

  .otp-box:focus {
    box-shadow: 0 0 0 3px rgba(14, 77, 58, 0.18);
  }

  @media (max-width: 1023px) {
    .split {
      grid-template-columns: 1fr;
      min-height: 0;
    }

    .brand-panel {
      display: none;
    }

    .auth-logo {
      display: block;
    }
  }

  @media (max-width: 640px) {
    .auth-side {
      padding: 24px 16px;
    }

    .auth-card {
      padding: 24px;
    }

    .otp-box {
      height: 46px;
      font-size: 18px;
    }
  }
</style>
