const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');

// 登录
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: '请输入邮箱和密码' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: '邮箱或密码错误' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: '邮箱或密码错误' });
    }

    if (user.disabled) {
      return res.status(403).json({ message: '账号已被禁用' });
    }

    // 更新最后登录时间
    user.lastLoginAt = new Date();
    await user.save();

    // 生成JWT
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      message: '登录成功',
      token,
      user: {
        id: user._id,
        email: user.email,
        nickname: user.nickname,
        role: user.role,
        tokens: user.tokens,
      },
    });
  } catch (error) {
    console.error('登录失败:', error);
    res.status(500).json({ message: '登录失败', error: error.message });
  }
});

// 获取用户信息
router.get('/profile', auth, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      email: req.user.email,
      nickname: req.user.nickname,
      role: req.user.role,
      disabled: req.user.disabled,
      createdAt: req.user.createdAt,
      modelConfig: req.user.modelConfig || { provider: 'default' },
      tokens: req.user.tokens,
    },
  });
});

// 更新昵称
router.put('/profile', auth, async (req, res) => {
  try {
    const { nickname } = req.body;
    if (nickname) {
      req.user.nickname = nickname;
      await req.user.save();
    }
    res.json({ message: '更新成功', nickname: req.user.nickname });
  } catch (error) {
    res.status(500).json({ message: '更新失败', error: error.message });
  }
});

// 获取模型配置
router.get('/model-config', auth, async (req, res) => {
  res.json({ modelConfig: req.user.modelConfig || { provider: 'default' } });
});

// 保存模型配置
router.put('/model-config', auth, async (req, res) => {
  try {
    const { provider } = req.body;

    if (provider && !['default', 'ollama', 'cloud'].includes(provider)) {
      return res.status(400).json({ message: '无效的 provider' });
    }

    const config = { provider: provider || 'default' };

    if (provider === 'ollama') {
      config.ollamaBaseUrl = req.body.ollamaBaseUrl || 'http://localhost:11434';
      config.ollamaWritingModel = req.body.ollamaWritingModel || '';
    } else if (provider === 'cloud') {
      config.cloudBaseUrl = req.body.cloudBaseUrl || '';
      config.cloudApiKey = req.body.cloudApiKey || '';
      config.cloudWritingModel = req.body.cloudWritingModel || '';
    }

    req.user.modelConfig = config;
    await req.user.save();
    res.json({ message: '模型配置已保存', modelConfig: config });
  } catch (error) {
    res.status(500).json({ message: '保存配置失败', error: error.message });
  }
});

// 用户统计
router.get('/stats', auth, async (req, res) => {
  try {
    const Novel = require('../models/Novel')
    const novels = await Novel.find({ userId: req.userId }).select('status currentWordCount')
    const totalNovels = novels.length
    const totalWords = novels.reduce((s, n) => s + (n.currentWordCount || 0), 0)
    const completedNovels = novels.filter(n => n.status === 'completed').length
    const inProgressNovels = novels.filter(n => n.status === 'generating' || n.status === 'paused').length
    res.json({ totalNovels, totalWords, completedNovels, inProgressNovels })
  } catch (error) {
    res.status(500).json({ message: '获取统计失败', error: error.message })
  }
})

// 获取本地 Ollama 模型列表
router.get('/ollama/models', auth, async (req, res) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch('http://localhost:11434/api/tags', {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Ollama 返回 ${response.status}`);
    }

    const data = await response.json();
    const models = (data.models || []).map(m => ({
      name: m.name,
      size: m.size,
    }));
    res.json({ models });
  } catch (error) {
    if (error.name === 'AbortError') {
      return res.status(504).json({ message: 'Ollama 连接超时' });
    }
    res.status(502).json({ message: '获取 Ollama 模型失败: ' + error.message });
  }
});

module.exports = router;
