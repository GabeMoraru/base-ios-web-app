<!-- Settings: the account (when the backend is on), Add to Home Screen (in Safari), and about. -->
<script lang="ts">
  import appConfig from '../../../app.config.ts';
  import {account, signInWithGoogle, signOut, signOutAnyway} from '../../app/account.ts';
  import {canAddToHomeScreen} from '../../kit/platform.ts';
  import {pulse, rise} from '../../kit/transitions.ts';
  import Icon from '../parts/Icon.svelte';
  import {openHomeScreenGuide} from './index.ts';
</script>

{#if account.available}
  <p class="groupLabel">Account</p>
  <ul class="group">
    <li>
      {#if account.signedIn}
        <div class="groupRow" {@attach pulse(account.signedIn)}>
          <Icon name="person" /><span class="email">{account.email}</span>
        </div>
      {/if}
    </li>
    <li>
      {#if account.signedIn}
        <button class="groupRow danger" id="signOut" disabled={account.busy} onclick={signOut}>Sign out</button>
      {:else}
        <button class="groupRow" id="signIn" disabled={account.busy} onclick={signInWithGoogle}>
          <Icon name="person" />Sign in with Google
          <span class="detail">Sync your devices</span>
        </button>
      {/if}
    </li>
  </ul>
  {#if account.message}
    <p class="message" role="status" in:rise>{account.message}</p>
  {/if}
  {#if account.signOutWouldLoseChanges}
    <ul class="group" in:rise>
      <li>
        <button class="groupRow danger" id="signOutAnyway" disabled={account.busy} onclick={signOutAnyway}>
          Sign out anyway
        </button>
      </li>
    </ul>
  {/if}
{/if}

{#if canAddToHomeScreen()}
  <ul class="group">
    <li>
      <button class="groupRow" id="openHomeScreenGuide" onclick={openHomeScreenGuide}>
        <Icon name="share" />Add to Home Screen<span class="detail"><Icon name="chevron" /></span>
      </button>
    </li>
  </ul>
{/if}

<p class="groupLabel">About</p>
<ul class="group">
  <li class="groupRow">{appConfig.name}<span class="detail">{appConfig.description}</span></li>
</ul>

<style>
  .email {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .danger {
    color: var(--color-danger);
  }
  .message {
    margin: calc(var(--space-4) * -1) var(--space-4) var(--space-5);
    font: var(--font-callout);
    color: var(--color-text-muted);
  }
  .detail {
    font: var(--font-callout);
    text-align: right;
  }
</style>
