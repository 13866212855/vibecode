'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Layers, Plus, X, Search, Check, SlidersHorizontal } from 'lucide-react';
import type { AgentSkillSummary } from '@/lib/skills-types';

interface SkillSelectorBarProps {
  skills: AgentSkillSummary[];
  selectedSkillIds: string[];
  onToggleSkill: (skillId: string) => void;
  onClearSkills: () => void;
  onOpenSettingsSkills: () => void;
  slashOpen: boolean;
  slashQuery: string;
  onCloseSlash: () => void;
  onConsumeSlashCommand?: () => void;
  isDark: boolean;
}

export default function SkillSelectorBar({
  skills,
  selectedSkillIds,
  onToggleSkill,
  onClearSkills,
  onOpenSettingsSkills,
  slashOpen,
  slashQuery,
  onCloseSlash,
  onConsumeSlashCommand,
  isDark,
}: SkillSelectorBarProps) {
  const [manualOpen, setManualOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('全部');
  const containerRef = useRef<HTMLDivElement>(null);

  const isPopoverOpen = manualOpen || slashOpen;
  const effectiveQuery = (slashOpen ? slashQuery : localSearch).trim().toLowerCase();

  useEffect(() => {
    if (!isPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setManualOpen(false);
        if (slashOpen) onCloseSlash();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isPopoverOpen, slashOpen, onCloseSlash]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    skills.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return ['全部', ...Array.from(set)];
  }, [skills]);

  const selectedSkills = useMemo(() => {
    const map = new Map(skills.map((s) => [s.id, s]));
    return selectedSkillIds.map((id) => map.get(id)).filter((s): s is AgentSkillSummary => Boolean(s));
  }, [skills, selectedSkillIds]);

  const filteredSkills = useMemo(() => {
    return skills.filter((s) => {
      if (activeCategory !== '全部' && s.category !== activeCategory) return false;
      if (!effectiveQuery) return true;
      return (
        s.name.toLowerCase().includes(effectiveQuery) ||
        s.description.toLowerCase().includes(effectiveQuery) ||
        s.category.toLowerCase().includes(effectiveQuery) ||
        s.slug.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [skills, activeCategory, effectiveQuery]);

  if (skills.length === 0) {
    return null;
  }

  return (
    <div ref={containerRef} className="relative px-3.5 pt-2 pb-1">
      {/* Compact Horizontal Skill Stacking Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => {
            if (slashOpen) onCloseSlash();
            setManualOpen((prev) => !prev);
          }}
          className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition shrink-0 whitespace-nowrap cursor-pointer ${
            selectedSkills.length > 0 || isPopoverOpen
              ? isDark
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-emerald-50 border-emerald-400 text-emerald-800'
              : isDark
              ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
          }`}
          title="勾选一个或多个教师发布的技能包叠加使用（也可在下方输入 / 唤起）"
        >
          <Layers className="w-3.5 h-3.5 text-emerald-500" />
          <span>组合技能</span>
          <span className="tabular-nums font-mono opacity-85">
            {selectedSkills.length > 0 ? `(${selectedSkills.length})` : '+'}
          </span>
        </button>

        {selectedSkills.length === 0 ? (
          <span className={`text-[11px] truncate ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            点击多选或输入 <span className="font-mono">/</span> 叠加教师发布的专业技能
          </span>
        ) : (
          <>
            {selectedSkills.map((skill) => (
              <button
                key={skill.id}
                type="button"
                onClick={() => onToggleSkill(skill.id)}
                title={`${skill.name} — 点击取消激活`}
                className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition shrink-0 whitespace-nowrap cursor-pointer ${
                  isDark
                    ? 'bg-slate-900 border-emerald-500/40 text-emerald-200 hover:bg-slate-800'
                    : 'bg-emerald-50/70 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <span className="max-w-[130px] truncate">{skill.name}</span>
                <X className="w-3 h-3 opacity-70" />
              </button>
            ))}

            <button
              type="button"
              onClick={onClearSkills}
              className={`text-[11px] px-1.5 py-1 rounded transition shrink-0 whitespace-nowrap cursor-pointer ${
                isDark ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              清空
            </button>
          </>
        )}
      </div>

      {/* Multi-Select Popover */}
      {isPopoverOpen && (
        <div
          className={`absolute left-3.5 right-3.5 bottom-full mb-2 z-40 rounded-2xl border shadow-2xl overflow-hidden ${
            isDark ? 'bg-slate-950 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {/* Popover Header & Search */}
          <div
            className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
              isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center space-x-2 min-w-0">
              <Layers className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="text-xs font-semibold truncate">
                勾选叠加技能（可多选组合）
              </span>
              <span className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                已选 {selectedSkills.length}/6
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  setManualOpen(false);
                  if (slashOpen) onCloseSlash();
                  onOpenSettingsSkills();
                }}
                className={`inline-flex items-center space-x-1 text-[11px] px-2 py-1 rounded-lg transition cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>设置默认</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualOpen(false);
                  if (slashOpen) onCloseSlash();
                }}
                className={`p-1 rounded-lg transition cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Search & Category Tabs */}
          <div className={`px-3.5 py-2 border-b space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            {!slashOpen && (
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="筛选技能名称或领域..."
                  className={`w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs focus:outline-none ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500 focus:border-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-600'
                  }`}
                />
              </div>
            )}

            {categories.length > 2 && (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition whitespace-nowrap cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-emerald-600 text-white'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Skills Checkbox List */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/40">
            {filteredSkills.length === 0 ? (
              <div className={`p-5 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                没有匹配的技能包
              </div>
            ) : (
              filteredSkills.map((skill) => {
                const checked = selectedSkillIds.includes(skill.id);
                const disabledLimit = !checked && selectedSkillIds.length >= 6;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={disabledLimit}
                    onClick={() => {
                      onToggleSkill(skill.id);
                      if (slashOpen && onConsumeSlashCommand) {
                        onConsumeSlashCommand();
                      }
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-3 transition cursor-pointer disabled:opacity-45 ${
                      checked
                        ? isDark
                          ? 'bg-emerald-500/10'
                          : 'bg-emerald-50/70'
                        : isDark
                        ? 'hover:bg-slate-900/80'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-2">
                        <span className="truncate">{skill.name}</span>
                        <span className={`text-[11px] font-normal ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                          {skill.category} · {skill.fileCount} 文件
                        </span>
                      </div>
                      <p className={`text-[11px] mt-0.5 line-clamp-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {skill.description}
                      </p>
                    </div>

                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition ${
                        checked
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : isDark
                          ? 'border-slate-700 bg-slate-900 text-transparent'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      {checked ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3 h-3 opacity-0" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
