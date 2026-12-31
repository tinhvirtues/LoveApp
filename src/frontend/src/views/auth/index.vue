<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../../stores/auth";

const auth = useAuthStore();
const router = useRouter();
const username = ref("");
const password = ref("");

async function submit() {
  if (await auth.login(username.value.trim(), password.value)) router.push("/");
}
</script>

<template>
  <main class="login-page">
    <section class="login-card">
      <div class="login-logo">♥</div>
      <p class="eyebrow centered">Private space</p>
      <h1>LoveTogether</h1>
      <p class="login-subtitle">
        Đăng nhập để vào không gian riêng của hai bạn.
      </p>

      <form @submit.prevent="submit">
        <label
          >Tài khoản<input v-model="username" autocomplete="username" required
        /></label>
        <label
          >Mật khẩu<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <p v-if="auth.error" class="form-error">{{ auth.error }}</p>
        <button
          class="primary-btn full"
          :disabled="auth.loading || !username || !password"
        >
          {{ auth.loading ? "Đang đăng nhập..." : "Đăng nhập 💗" }}
        </button>
      </form>
    </section>
  </main>
</template>
