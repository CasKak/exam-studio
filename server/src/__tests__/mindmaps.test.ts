import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type AppBundle } from '../app';

describe('MindMaps API & Multi-Course Persistence', () => {
  const tempDirs: string[] = [];
  const bundles: AppBundle[] = [];

  function bootApp() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-mm-test-'));
    tempDirs.push(dir);
    const bundle = createApp({ dataDir: dir });
    bundles.push(bundle);
    return bundle;
  }

  afterEach(() => {
    while (bundles.length > 0) {
      bundles.pop()?.ctx.close();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('auto-seeds the built-in Software Engineering mind map on startup and preserves node progress on reboot', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-mm-seed-'));
    tempDirs.push(dir);
    const b1 = createApp({ dataDir: dir });
    try {
      const res = await request(b1.app).get('/api/courses/course-se-2026/mindmaps').expect(200);
      expect(res.body.mindmaps.length).toBeGreaterThanOrEqual(1);
      const builtin = res.body.mindmaps.find((m: { id: string }) => m.id === 'map-se-jichao');
      expect(builtin).toBeTruthy();
      expect(builtin.isBuiltin).toBe(true);
      expect(builtin.root.children).toHaveLength(6);

      // Verify key visual diagrams are embedded (DFD symbols, Waterfall, Gantt/PERT, etc.)
      const findNode = (node: { id: string; diagrams?: unknown[]; children?: unknown[] }, id: string): { id: string; diagrams?: unknown[] } | null => {
        if (node.id === id) return node;
        for (const child of (node.children || []) as Array<{ id: string; diagrams?: unknown[]; children?: unknown[] }>) {
          const found = findNode(child, id);
          if (found) return found;
        }
        return null;
      };
      expect(findNode(builtin.root, 'ch3-sa-dfd')?.diagrams?.length).toBeGreaterThanOrEqual(1);
      expect(findNode(builtin.root, 'ch1-waterfall')?.diagrams?.length).toBeGreaterThanOrEqual(1);
      expect(findNode(builtin.root, 'ch4-detail-ns-pad')?.diagrams?.length).toBe(2);
      expect(findNode(builtin.root, 'ch6-plan')?.diagrams?.length).toBeGreaterThanOrEqual(1);

      // Save user progress on a node
      await request(b1.app)
        .put('/api/courses/course-se-2026/mindmaps/map-se-jichao/nodes/ch5-wb-ex/state')
        .send({ status: 'learning', note: '重点背条件组合覆盖 4 组用例' })
        .expect(200);
    } finally {
      b1.ctx.close();
    }

    // Reopen same DB and confirm built-in sync preserves user node progress
    const b2 = createApp({ dataDir: dir });
    bundles.push(b2);
    const res2 = await request(b2.app).get('/api/courses/course-se-2026/mindmaps/map-se-jichao').expect(200);
    expect(res2.body.mindmap.nodeStates['ch5-wb-ex'].status).toBe('learning');
    expect(res2.body.mindmap.nodeStates['ch5-wb-ex'].note).toBe('重点背条件组合覆盖 4 组用例');
  });

  it('supports creating Markdown mindmaps, persisting node states, backup/restore, and multi-course bank generation', async () => {
    const { app } = bootApp();

    // Create a brand new course (multi-course test)
    const courseRes = await request(app)
      .post('/api/courses')
      .send({ name: '操作系统', code: 'OS-2026', description: 'OS 复习课程', color: '#059669' })
      .expect(201);
    const courseId = courseRes.body.course.id as string;

    // Seed 2 questions across 2 chapters into the new course
    await request(app)
      .post('/api/questions')
      .send({
        courseId,
        chapter: '第 1 章 进程管理',
        type: 'single_choice',
        stem: '进程与程序的本质区别是什么？',
        options: [
          { key: 'A', text: '动态性' },
          { key: 'B', text: '静态性' },
        ],
        answer: 'A',
        tags: ['进程状态', '核心概念'],
      })
      .expect(201);

    await request(app)
      .post('/api/questions')
      .send({
        courseId,
        chapter: '第 2 章 内存管理',
        type: 'short_answer',
        stem: '简述分页与分段的区别。',
        answer: '分页面向物理存储，分段面向逻辑模块。',
        tags: ['分页分段'],
      })
      .expect(201);

    // 1. AI prompt endpoint injects the course's real chapters
    const promptRes = await request(app)
      .get(`/api/courses/${courseId}/mindmaps/ai-prompt`)
      .expect(200);
    expect(promptRes.body.chapters).toContain('第 1 章 进程管理');
    expect(promptRes.body.jsonPrompt).toContain('操作系统');

    // 2. Auto-generate mindmap from course bank
    const genRes = await request(app)
      .post(`/api/courses/${courseId}/mindmaps/generate-from-bank`)
      .send({})
      .expect(201);
    const genMap = genRes.body.mindmap;
    expect(genMap.root.title).toBe('操作系统');
    expect(genMap.root.children.length).toBe(2);
    expect(genMap.root.children[0].mappedChapters[0]).toContain('第 1 章');

    // 3. Import custom Markdown mindmap
    const mdRes = await request(app)
      .post(`/api/courses/${courseId}/mindmaps`)
      .send({
        title: 'OS 死锁专题图',
        markdown: '# 死锁\n## 四个必要条件\n- 互斥\n- 占有并等待\n- 非剥夺\n- 循环等待',
      })
      .expect(201);
    const mdMapId = mdRes.body.mindmap.id as string;
    expect(mdRes.body.mindmap.root.children[0].title).toBe('四个必要条件');
    expect(mdRes.body.mindmap.root.children[0].children).toHaveLength(4);

    // 4. Persist node mastery state & note
    const nodeId = mdRes.body.mindmap.root.children[0].id as string;
    await request(app)
      .put(`/api/courses/${courseId}/mindmaps/${mdMapId}/nodes/${encodeURIComponent(nodeId)}/state`)
      .send({ status: 'mastered', note: '口诀：互占不循' })
      .expect(200);

    const listRes = await request(app).get(`/api/courses/${courseId}/mindmaps`).expect(200);
    expect(listRes.body.mindmaps).toHaveLength(2);
    const reloadedMdMap = listRes.body.mindmaps.find((m: { id: string }) => m.id === mdMapId);
    expect(reloadedMdMap.nodeStates[nodeId].status).toBe('mastered');
    expect(reloadedMdMap.nodeStates[nodeId].note).toBe('口诀：互占不循');

    // 5. Full backup & restore preserves mindmaps & node states
    const backupRes = await request(app).get('/api/settings/backup').expect(200);
    const backup = backupRes.body;
    expect(Array.isArray(backup.course_mindmaps)).toBe(true);
    expect(Array.isArray(backup.mindmap_node_states)).toBe(true);

    // Reset states, then restore backup and confirm state comes back
    await request(app).post(`/api/courses/${courseId}/mindmaps/${mdMapId}/reset-states`).expect(200);
    const afterReset = await request(app).get(`/api/courses/${courseId}/mindmaps/${mdMapId}`).expect(200);
    expect(Object.keys(afterReset.body.mindmap.nodeStates)).toHaveLength(0);

    await request(app).post('/api/settings/restore').send(backup).expect(200);
    const afterRestore = await request(app).get(`/api/courses/${courseId}/mindmaps/${mdMapId}`).expect(200);
    expect(afterRestore.body.mindmap.nodeStates[nodeId].status).toBe('mastered');
    expect(afterRestore.body.mindmap.nodeStates[nodeId].note).toBe('口诀：互占不循');

    // 6. Delete custom mindmap
    await request(app).delete(`/api/courses/${courseId}/mindmaps/${mdMapId}`).expect(200);
    const afterDel = await request(app).get(`/api/courses/${courseId}/mindmaps`).expect(200);
    expect(afterDel.body.mindmaps).toHaveLength(1);
  });
});
