<template>
  <div class="page-container profile-page">
    <div class="page-header">
      <span>我的</span>
    </div>

    <div class="profile-content">
      <!-- 未登录 -->
      <div v-if="!authStore.isLoggedIn" class="card not-logged-in">
        <div class="avatar-placeholder">👤</div>
        <div class="text" style="margin:12px 0;font-size:16px;">请先登录</div>
        <button class="btn btn-primary btn-block" @click="goToLogin">登录</button>
      </div>

      <!-- 已登录 -->
      <div v-else>
        <!-- 用户信息 -->
        <div class="card user-card">
          <div class="avatar">{{ authStore.user?.email?.charAt(0).toUpperCase() || 'U' }}</div>
          <div class="user-info">
            <div class="user-name">{{ authStore.user?.nickname || '书友' }}</div>
            <div class="user-email">{{ authStore.user?.email }}</div>
          </div>
        </div>

        <!-- 统计 -->
        <div class="card stats-card">
          <div class="section-title">我的统计</div>
          <div class="stats-grid">
            <div class="stat-item"><div class="stat-number">{{ stats.totalNovels }}</div><div class="stat-label">作品</div></div>
            <div class="stat-item"><div class="stat-number">{{ stats.totalWords }}</div><div class="stat-label">总字数</div></div>
            <div class="stat-item"><div class="stat-number">{{ stats.completedNovels }}</div><div class="stat-label">已完成</div></div>
            <div class="stat-item"><div class="stat-number">{{ stats.inProgressNovels }}</div><div class="stat-label">进行中</div></div>
          </div>
        </div>

        <!-- 昵称 -->
        <div class="card">
          <div class="section-title">修改昵称</div>
          <div class="nickname-edit">
            <input v-model="newNickname" class="input" placeholder="输入新昵称" maxlength="20" />
            <button class="btn btn-primary btn-sm" @click="updateNickname" :disabled="!newNickname.trim()">保存</button>
          </div>
        </div>

        <!-- 模型配置（仅管理员） -->
        <div v-if="authStore.user?.role === 'admin'" class="card model-config-card">
          <div class="section-title">AI 模型配置</div>
          <div class="config-desc">配置 AI 生成小说使用的模型</div>

          <div class="form-group">
            <label>模型来源</label>
            <select v-model="modelConfig.provider" class="input select-input">
              <option value="default">默认（系统配置）</option>
              <option value="ollama">Ollama 本地模型</option>
              <option value="cloud">云端 API</option>
            </select>
          </div>

          <!-- Ollama -->
          <template v-if="modelConfig.provider === 'ollama'">
            <div class="form-group">
              <label>Ollama 地址</label>
              <input v-model="modelConfig.ollamaBaseUrl" class="input" placeholder="http://localhost:11434" />
            </div>
            <div class="form-group">
              <label>写作模型</label>
              <input v-model="modelConfig.ollamaWritingModel" class="input" placeholder="deepseek-v2.5" />
            </div>
          </template>

          <!-- 云端自定义 -->
          <template v-if="modelConfig.provider === 'cloud'">
            <div class="form-group">
              <label>API URL</label>
              <input v-model="modelConfig.cloudBaseUrl" class="input" placeholder="https://api.siliconflow.cn/v1" />
            </div>
            <div class="form-group">
              <label>API Key</label>
              <input v-model="modelConfig.cloudApiKey" class="input" type="password" placeholder="sk-..." />
            </div>
            <div class="form-group">
              <label>写作模型</label>
              <input v-model="modelConfig.cloudWritingModel" class="input" placeholder="deepseek-ai/DeepSeek-V4-Flash" />
            </div>
          </template>

          <button class="btn btn-primary btn-block" style="margin-top:14px;" :disabled="savingConfig" @click="saveConfig">
            {{ savingConfig ? '保存中...' : '保存配置' }}
          </button>
          <div v-if="configMsg" class="config-msg" :class="{ ok: configMsgOk }">{{ configMsg }}</div>
        </div>

        <!-- 退出登录 -->
        <button class="btn btn-outline btn-block logout-btn" @click="handleLogout">退出登录</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useNovelStore } from '../stores/novel'

const router = useRouter()
const authStore = useAuthStore()
const novelStore = useNovelStore()
const newNickname = ref('')

// Token（简化版，只显示不管理）
const totalTokens = ref(0)
const usedTokens = ref(0)
const availableTokens = ref(0)

// 模型配置
const modelConfig = ref({
  provider: 'default',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaWritingModel: '',
  cloudBaseUrl: 'https://api.siliconflow.cn/v1',
  cloudApiKey: '',
  cloudWritingModel: '',
})
const savingConfig = ref(false)
const configMsg = ref('')
const configMsgOk = ref(false)

// 统计
const stats = ref({ totalNovels: 0, totalWords: 0, completedNovels: 0, inProgressNovels: 0 })

onMounted(async () => {
  if (!authStore.isLoggedIn) return
  loadStats()
  loadModelConfig()
})

async function loadStats() {
  try { stats.value = await authStore.getUserStats() }
  catch (e) { console.error('获取统计失败:', e) }
}

async function loadModelConfig() {
  try {
    const config = await authStore.getModelConfig()
    if (config) modelConfig.value = { ...modelConfig.value, ...config }
  } catch (e) { console.error('加载模型配置失败:', e) }
}

async function saveConfig() {
  savingConfig.value = true; configMsg.value = ''
  try {
    await authStore.saveModelConfig({
      provider: modelConfig.value.provider,
      ollamaBaseUrl: modelConfig.value.ollamaBaseUrl,
      ollamaWritingModel: modelConfig.value.ollamaWritingModel,
      cloudBaseUrl: modelConfig.value.cloudBaseUrl,
      cloudApiKey: modelConfig.value.cloudApiKey,
      cloudWritingModel: modelConfig.value.cloudWritingModel,
    })
    configMsg.value = '✅ 配置已保存'
    configMsgOk.value = true
  } catch (e) {
    configMsg.value = '❌ ' + (e.response?.data?.message || e.message)
    configMsgOk.value = false
  }
  savingConfig.value = false
}

function goToLogin() { router.push('/login') }

async function updateNickname() {
  if (!newNickname.value.trim()) return
  try {
    await authStore.updateNickname(newNickname.value.trim())
    alert('昵称已更新')
  } catch (e) {
    alert('更新失败: ' + (e.response?.data?.message || e.message))
  }
}

async function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.profile-page { padding-top: var(--header-height); }
.page-header {
  position: fixed; top: 0; left: 0; right: 0; height: var(--header-height);
  background: var(--card-bg); display: flex; align-items: center; justify-content: center;
  font-size: 16px; font-weight: 600; border-bottom: 1px solid var(--border-color); z-index: 100;
}
.profile-content { padding: 8px 0; }
.not-logged-in { text-align: center; padding: 40px 20px; }
.avatar-placeholder { font-size: 48px; }
.user-card { display: flex; align-items: center; gap: 14px; }
.avatar {
  width: 48px; height: 48px; border-radius: 50%;
  background: linear-gradient(135deg, var(--primary-color), #ff6b6b);
  color: white; display: flex; align-items: center; justify-content: center;
  font-size: 20px; font-weight: 700; flex-shrink: 0;
}
.user-info { flex: 1; min-width: 0; }
.user-name { font-size: 16px; font-weight: 600; color: var(--text-primary); }
.user-email { font-size: 12px; color: var(--text-light); margin-top: 2px; }
.stats-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 8px; }
.stat-item { text-align: center; }
.stat-number { font-size: 18px; font-weight: 700; color: var(--primary-color); }
.stat-label { font-size: 12px; color: var(--text-light); margin-top: 2px; }
.nickname-edit { display: flex; gap: 8px; }
.nickname-edit .input { flex: 1; }
.model-config-card { border: 1px solid #ffe0d0; }
.config-desc { font-size: 12px; color: var(--text-light); margin-bottom: 12px; }
.form-group { margin-bottom: 14px; }
.form-group label { display: block; font-size: 13px; font-weight: 500; color: var(--text-secondary); margin-bottom: 6px; }
.select-input { appearance: auto; cursor: pointer; }
.config-msg { margin-top: 10px; font-size: 14px; font-weight: 500; color: var(--error-color); }
.config-msg.ok { color: var(--success-color); }
.logout-btn { margin-top: 12px; color: var(--error-color); border-color: var(--error-color); }
.logout-btn:hover { background: #fff1f0; }
</style>
