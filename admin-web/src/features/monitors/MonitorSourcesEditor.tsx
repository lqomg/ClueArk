import { useEffect, useMemo, useState, type Key } from 'react';
import { Alert, Button, Card, Input, Segmented, Select, Slider, Space, Transfer, Typography, message } from 'antd';
import { patchMonitorSources, patchMonitorTopicScope } from '@/features/monitors/api';
import { listAllSources } from '@/features/sources/api';
import type { AdminMonitorDetail, AdminSource, MonitorFeedStrictness, MonitorSourceBinding, MonitorSourceRole, MonitorTopicScope } from '@/shared/types';
import {
  MIN_COSINE_PRESETS,
  MONITOR_MIN_COSINE_UI_MAX,
  MONITOR_MIN_COSINE_UI_MIN,
  clampMonitorMinCosineUi,
  percentToRelevance,
  relevanceToPercent,
} from '@/shared/utils/relevanceScore';
import { simPresetLabel } from '@/shared/constants/monitor-labels';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

interface SourceTransferItem {
  key: string;
  title: string;
  description?: string;
  disabled?: boolean;
  enabled: boolean;
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

function normalizeBindings(keys: string[], bindings: MonitorSourceBinding[] | undefined): MonitorSourceBinding[] {
  const byId = new Map((bindings ?? []).map((binding) => [binding.sourceId, binding]));
  return keys.map((sourceId) => {
    const prev = byId.get(sourceId);
    const role = prev?.role ?? 'reference_source';
    return {
      sourceId,
      role,
      feedStrictness:
        role === 'primary_subject_feed' ? prev?.feedStrictness ?? 'filtered' : undefined,
    };
  });
}

function bindingsEqual(a: MonitorSourceBinding[], b: MonitorSourceBinding[]): boolean {
  if (a.length !== b.length) return false;
  const map = new Map(
    b.map((binding) => [
      binding.sourceId,
      `${binding.role}:${binding.feedStrictness ?? 'filtered'}`,
    ]),
  );
  return a.every(
    (binding) =>
      map.get(binding.sourceId) === `${binding.role}:${binding.feedStrictness ?? 'filtered'}`,
  );
}

function topicScopeEquals(a: MonitorTopicScope, b: MonitorTopicScope): boolean {
  if (a.notes !== b.notes) return false;
  if (a.focus.length !== b.focus.length || a.exclude.length !== b.exclude.length) return false;
  return a.focus.every((v, i) => v === b.focus[i]) && a.exclude.every((v, i) => v === b.exclude[i]);
}

export function MonitorSourcesEditor({
  monitor,
  onSaved,
}: {
  monitor: AdminMonitorDetail;
  onSaved: (next: AdminMonitorDetail) => void;
}) {
  const { t } = useTranslation();
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [loadingSources, setLoadingSources] = useState(true);
  const [targetKeys, setTargetKeys] = useState<string[]>(monitor.sourceIds);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set(monitor.sourceIds));
  const [minCosine, setMinCosine] = useState(() => clampMonitorMinCosineUi(monitor.minCosine));
  const [savedMinCosine, setSavedMinCosine] = useState(() => clampMonitorMinCosineUi(monitor.minCosine));
  const [topicScope, setTopicScope] = useState<MonitorTopicScope>(monitor.topicScope ?? { focus: [], exclude: [], notes: '' });
  const [savedTopicScope, setSavedTopicScope] = useState<MonitorTopicScope>(monitor.topicScope ?? { focus: [], exclude: [], notes: '' });
  const [sourceBindings, setSourceBindings] = useState<MonitorSourceBinding[]>(() =>
    normalizeBindings(monitor.sourceIds, monitor.sourceBindings),
  );
  const [savedSourceBindings, setSavedSourceBindings] = useState<MonitorSourceBinding[]>(() =>
    normalizeBindings(monitor.sourceIds, monitor.sourceBindings),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const keys = [...monitor.sourceIds];
    const mc = clampMonitorMinCosineUi(monitor.minCosine);
    setTargetKeys(keys);
    setSavedKeys(new Set(keys));
    setMinCosine(mc);
    setSavedMinCosine(mc);
    const scope = monitor.topicScope ?? { focus: [], exclude: [], notes: '' };
    setTopicScope(scope);
    setSavedTopicScope(scope);
    const bindings = normalizeBindings(keys, monitor.sourceBindings);
    setSourceBindings(bindings);
    setSavedSourceBindings(bindings);
  }, [monitor.id, monitor.sourceIds, monitor.minCosine, monitor.topicScope, monitor.sourceBindings]);

  useEffect(() => {
    let alive = true;
    setLoadingSources(true);
    listAllSources(true)
      .then((items) => {
        if (alive) setSources(items);
      })
      .catch(() => {
        message.error(t('monitors.sourcesEditor.loadFailed'));
      })
      .finally(() => {
        if (alive) setLoadingSources(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const bindingById = useMemo(
    () => new Map(sourceBindings.map((binding) => [binding.sourceId, binding])),
    [sourceBindings],
  );
  const socialRoleSources = useMemo(
    () =>
      targetKeys
        .map((id) => sourceById.get(id))
        .filter((source): source is AdminSource => source?.kind === 'social'),
    [targetKeys, sourceById],
  );

  const transferData = useMemo<SourceTransferItem[]>(() => {
    const seen = new Set<string>();
    const items: SourceTransferItem[] = [];
    for (const s of sources) {
      seen.add(s.id);
      items.push({
        key: s.id,
        title: s.displayName,
        description: s.enabled ? s.kind : t('monitors.sourcesEditor.kindHardDisabled', { kind: s.kind }),
        disabled: !s.enabled && !targetKeys.includes(s.id),
        enabled: s.enabled,
      });
    }
    for (const id of targetKeys) {
      if (seen.has(id)) continue;
      items.push({
        key: id,
        title: id,
        description: t('monitors.sourcesEditor.hardDisabledOrMissing'),
        disabled: false,
        enabled: false,
      });
    }
    return items;
  }, [sources, targetKeys, t]);

  const disabledBoundKeys = useMemo(() => {
    if (loadingSources) return [];
    return targetKeys.filter((id) => {
      const source = sourceById.get(id);
      return !source || !source.enabled;
    });
  }, [targetKeys, sourceById, loadingSources]);

  const dirty = useMemo(() => {
    const current = new Set(targetKeys);
    return !setsEqual(current, savedKeys) || minCosine !== savedMinCosine || !topicScopeEquals(topicScope, savedTopicScope) || !bindingsEqual(sourceBindings, savedSourceBindings);
  }, [targetKeys, savedKeys, minCosine, savedMinCosine, topicScope, savedTopicScope, sourceBindings, savedSourceBindings]);

  const percent = relevanceToPercent(minCosine);

  async function save() {
    if (disabledBoundKeys.length > 0) {
      message.warning(t('monitors.sourcesEditor.removeInvalidFirst'));
      return;
    }
    setSaving(true);
    try {
      const sourcesDirty =
        !setsEqual(new Set(targetKeys), savedKeys) ||
        minCosine !== savedMinCosine ||
        !bindingsEqual(sourceBindings, savedSourceBindings);
      let updated: AdminMonitorDetail = monitor;
      if (sourcesDirty) {
        updated = await patchMonitorSources(monitor.id, {
          sourceIds: targetKeys,
          sourceBindings: normalizeBindings(targetKeys, sourceBindings),
          minCosine,
        });
        setSavedKeys(new Set(targetKeys));
        setSavedMinCosine(minCosine);
        const nextBindings = normalizeBindings(updated.sourceIds, updated.sourceBindings);
        setSourceBindings(nextBindings);
        setSavedSourceBindings(nextBindings);
      }
      if (!topicScopeEquals(topicScope, savedTopicScope)) {
        updated = await patchMonitorTopicScope(monitor.id, topicScope);
        setSavedTopicScope(topicScope);
      }
      onSaved(updated);
      message.success(t('monitors.sourcesEditor.updated'));
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('monitors.sourcesEditor.updateFailed'));
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    const keys = [...monitor.sourceIds];
    const mc = clampMonitorMinCosineUi(monitor.minCosine);
    setTargetKeys(keys);
    setMinCosine(mc);
    setTopicScope(monitor.topicScope ?? { focus: [], exclude: [], notes: '' });
    setSourceBindings(normalizeBindings(keys, monitor.sourceBindings));
  }

  function handleTransferChange(keys: Key[]) {
    const nextKeys = keys.map(String);
    setTargetKeys(nextKeys);
    setSourceBindings(normalizeBindings(nextKeys, sourceBindings));
  }

  function setSourceRole(sourceId: string, role: MonitorSourceRole) {
    setSourceBindings(
      targetKeys.map((id) => {
        const prev = bindingById.get(id);
        const nextRole = id === sourceId ? role : prev?.role ?? 'reference_source';
        return {
          sourceId: id,
          role: nextRole,
          feedStrictness:
            nextRole === 'primary_subject_feed' ? prev?.feedStrictness ?? 'filtered' : undefined,
        };
      }),
    );
  }

  function setFeedStrictness(sourceId: string, feedStrictness: MonitorFeedStrictness) {
    setSourceBindings(
      targetKeys.map((id) => {
        const prev = bindingById.get(id);
        const role = prev?.role ?? 'reference_source';
        return {
          sourceId: id,
          role,
          feedStrictness:
            id === sourceId
              ? feedStrictness
              : role === 'primary_subject_feed'
                ? prev?.feedStrictness ?? 'filtered'
                : undefined,
        };
      }),
    );
  }

  return (
    <Card title={t('monitors.sourcesEditor.cardTitle')} style={{ marginTop: 16 }}>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
        {t('monitors.sourcesEditor.cardIntro')}
      </Typography.Paragraph>

      <div style={{ marginBottom: 24 }}>
        <Typography.Text strong>{t('monitors.sourcesEditor.topicScope')}</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8, maxWidth: 520 }}>
          {t('monitors.sourcesEditor.topicScopeHint')}
        </Typography.Paragraph>
        <Space direction="vertical" style={{ width: '100%', maxWidth: 640 }} size="middle">
          <div>
            <Typography.Text>{t('monitors.sourcesEditor.focus')}</Typography.Text>
            <Select
              mode="tags"
              style={{ width: '100%', marginTop: 8 }}
              placeholder={t('monitors.sourcesEditor.focusPlaceholder')}
              value={topicScope.focus}
              onChange={(focus) => setTopicScope((prev) => ({ ...prev, focus: focus.slice(0, 12) }))}
            />
          </div>
          <div>
            <Typography.Text>{t('monitors.sourcesEditor.exclude')}</Typography.Text>
            <Select
              mode="tags"
              style={{ width: '100%', marginTop: 8 }}
              placeholder={t('monitors.sourcesEditor.excludePlaceholder')}
              value={topicScope.exclude}
              onChange={(exclude) => setTopicScope((prev) => ({ ...prev, exclude: exclude.slice(0, 12) }))}
            />
          </div>
          <div>
            <Typography.Text>{t('monitors.sourcesEditor.notes')}</Typography.Text>
            <Input.TextArea
              rows={3}
              maxLength={1000}
              style={{ marginTop: 8 }}
              value={topicScope.notes}
              onChange={(e) => setTopicScope((prev) => ({ ...prev, notes: e.target.value }))}
            />
          </div>
        </Space>
      </div>

      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <Typography.Text strong>{t('monitors.sourcesEditor.minSimilarity')}</Typography.Text>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0, maxWidth: 520 }}>
              {t('monitors.sourcesEditor.minSimilarityHint')}
            </Typography.Paragraph>
          </div>
          <Typography.Text style={{ fontSize: 24, fontVariantNumeric: 'tabular-nums' }}>{percent}</Typography.Text>
        </div>
        <div style={{ marginTop: 12 }}>
          <Segmented
            options={MIN_COSINE_PRESETS.map((p) => ({
              label: simPresetLabel(p.key),
              value: p.value,
            }))}
            value={MIN_COSINE_PRESETS.find((p) => relevanceToPercent(p.value) === percent)?.value}
            onChange={(v) => setMinCosine(clampMonitorMinCosineUi(Number(v)))}
          />
        </div>
        <Slider
          min={relevanceToPercent(MONITOR_MIN_COSINE_UI_MIN)}
          max={relevanceToPercent(MONITOR_MIN_COSINE_UI_MAX)}
          value={percent}
          onChange={(v) => setMinCosine(clampMonitorMinCosineUi(percentToRelevance(v)))}
          style={{ maxWidth: 480, marginTop: 16 }}
        />
      </div>

      <Typography.Text strong>{t('monitors.sourcesEditor.sourceBinding')}</Typography.Text>
      {disabledBoundKeys.length > 0 ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 8, marginBottom: 8 }}
          message={t('monitors.sourcesEditor.disabledBound', { count: disabledBoundKeys.length })}
        />
      ) : null}

      <Transfer
        dataSource={transferData}
        targetKeys={targetKeys}
        onChange={handleTransferChange}
        render={(item) => item.title ?? item.key}
        listStyle={{ width: '100%', height: 360 }}
        titles={[t('monitors.sourcesEditor.transferSelectable'), t('monitors.sourcesEditor.transferBound')]}
        showSearch
        filterOption={(input, item) =>
          `${item.title ?? ''} ${item.description ?? ''}`.toLowerCase().includes(input.trim().toLowerCase())
        }
        disabled={loadingSources || saving}
        style={{ marginTop: 8 }}
      />

      <div style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <Typography.Text strong>{t('monitors.sourcesEditor.sourceRelation')}</Typography.Text>
          <Typography.Text type="secondary">{socialRoleSources.length}</Typography.Text>
        </div>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          {t('monitors.sourcesEditor.relationHint')}
        </Typography.Paragraph>
        {socialRoleSources.length === 0 ? (
          <div
            style={{
              border: '1px dashed #d9d9d9',
              borderRadius: 8,
              padding: '18px 16px',
              background: '#fafafa',
            }}
          >
            <Typography.Text type="secondary">{t('monitors.sourcesEditor.noSocial')}</Typography.Text>
          </div>
        ) : (
          <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, overflowX: 'auto' }}>
            <div style={{ minWidth: 760 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(180px, 1.2fr) minmax(260px, 1fr) minmax(220px, 0.9fr)',
                  gap: 12,
                  alignItems: 'center',
                  padding: '10px 12px',
                  background: '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <Typography.Text type="secondary">{t('monitors.sourcesEditor.sourceBinding')}</Typography.Text>
                <Typography.Text type="secondary">{t('monitors.sourcesEditor.sourceRelation')}</Typography.Text>
                <Typography.Text type="secondary">{t('monitors.sourcesEditor.feedScope')}</Typography.Text>
              </div>
              {socialRoleSources.map((source, index) => {
              const binding = bindingById.get(source.id);
              const role = binding?.role ?? 'reference_source';
              const feedStrictness = binding?.feedStrictness ?? 'filtered';
              return (
                <div
                  key={source.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(180px, 1.2fr) minmax(260px, 1fr) minmax(220px, 0.9fr)',
                    gap: 12,
                    alignItems: 'center',
                    padding: 12,
                    borderTop: index === 0 ? undefined : '1px solid #f0f0f0',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <Typography.Text strong style={{ display: 'block' }}>
                      {source.displayName}
                    </Typography.Text>
                    <Typography.Text type="secondary">{source.kind}</Typography.Text>
                  </div>
                  <Segmented
                    block
                    options={[
                      { label: t('monitors.sourcesEditor.roleReference'), value: 'reference_source' },
                      { label: t('monitors.sourcesEditor.rolePrimary'), value: 'primary_subject_feed' },
                    ]}
                    value={role}
                    onChange={(value) => setSourceRole(source.id, value as MonitorSourceRole)}
                  />
                  <Segmented
                    block
                    disabled={role !== 'primary_subject_feed'}
                    options={[
                      { label: t('monitors.sourcesEditor.feedFiltered'), value: 'filtered' },
                      { label: t('monitors.sourcesEditor.feedAll'), value: 'all' },
                    ]}
                    value={role === 'primary_subject_feed' ? feedStrictness : 'filtered'}
                    onChange={(value) => setFeedStrictness(source.id, value as MonitorFeedStrictness)}
                  />
                </div>
              );
              })}
            </div>
          </div>
        )}
      </div>

      <Space style={{ marginTop: 16 }}>
        <Button type="primary" disabled={!dirty || saving || loadingSources} loading={saving} onClick={() => void save()}>
          {t('monitors.sourcesEditor.saveSettings')}
        </Button>
        <Button disabled={!dirty || saving} onClick={reset}>
          {t('monitors.sourcesEditor.discard')}
        </Button>
      </Space>
    </Card>
  );
}
