import React from 'react';
import { Pause, Play } from '@phosphor-icons/react';
import { DEFAULT_CUSTOM_JOINTS } from '../../../core/catalog';
import { AnimationId, CustomJointOverrides, PoseId } from '../../../types/character';
import { SliderField, SwitchField } from '../../InspectorControls';
import { RigSectionProps } from '../types';

interface JointDescriptor {
  joint: keyof CustomJointOverrides;
  axis: 'x' | 'y' | 'z';
  label: string;
  min: number;
  max: number;
}

const POSE_OPTIONS: ReadonlyArray<{ id: PoseId; label: string }> = [
  { id: 'neutral', label: 'Neutra' },
  { id: 'tpose', label: 'T-Pose' },
  { id: 'apose', label: 'A-Pose' },
  { id: 'heroic', label: 'Heroica' },
  { id: 'relaxed', label: 'Relaxada' },
  { id: 'wave', label: 'Acenando' },
  { id: 'custom', label: 'Manual' },
];

const ANIMATION_OPTIONS: ReadonlyArray<{ id: AnimationId; label: string }> = [
  { id: 'idle', label: 'Respiração' },
  { id: 'walk', label: 'Caminhada' },
  { id: 'run', label: 'Corrida' },
  { id: 'wave', label: 'Saudação' },
  { id: 'jump', label: 'Salto' },
  { id: 'none', label: 'Nenhuma' },
];

const JOINT_CONTROLS: readonly JointDescriptor[] = [
  { joint: 'head', axis: 'y', label: 'Cabeça (Yaw)', min: -45, max: 45 },
  { joint: 'spine', axis: 'x', label: 'Coluna (Inclinação)', min: -35, max: 35 },
  { joint: 'upperArmL', axis: 'z', label: 'Braço Esq. (Abrir)', min: -20, max: 150 },
  { joint: 'upperArmR', axis: 'z', label: 'Braço Dir. (Abrir)', min: -150, max: 20 },
  { joint: 'forearmL', axis: 'x', label: 'Antebraço Esq.', min: -130, max: 10 },
  { joint: 'forearmR', axis: 'x', label: 'Antebraço Dir.', min: -130, max: 10 },
  { joint: 'thighL', axis: 'x', label: 'Perna Esq.', min: -70, max: 60 },
  { joint: 'thighR', axis: 'x', label: 'Perna Dir.', min: -70, max: 60 },
  { joint: 'thighL', axis: 'z', label: 'Abertura perna Esq.', min: -30, max: 55 },
  { joint: 'thighR', axis: 'z', label: 'Abertura perna Dir.', min: -55, max: 30 },
  { joint: 'shinL', axis: 'x', label: 'Joelho Esq.', min: 0, max: 135 },
  { joint: 'shinR', axis: 'x', label: 'Joelho Dir.', min: 0, max: 135 },
];

export const RigSection: React.FC<RigSectionProps> = ({ value, onPatch, onPatchJoint }) => (
  <div className="space-y-2.5">
    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
        Pose estática
      </span>
      <div className="grid grid-cols-3 gap-1">
        {POSE_OPTIONS.map((opt) => {
          const active = value.pose === opt.id && !value.isPlaying;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPatch({ pose: opt.id, isPlaying: false })}
              aria-pressed={active}
              className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-medium truncate transition-colors ${
                active
                  ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/20 text-[#0F766E] dark:text-[#5EEAD4] font-semibold'
                  : 'border-[#E2E8F0] dark:border-[#272D38] bg-white dark:bg-[#191D25] text-[#475569] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#3A4354]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>

    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
        Animação em tempo real
      </span>
      <div className="grid grid-cols-3 gap-1">
        {ANIMATION_OPTIONS.map((opt) => {
          const active = value.animation === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPatch({ animation: opt.id, isPlaying: opt.id !== 'none' })}
              aria-pressed={active}
              className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-medium truncate transition-colors ${
                active
                  ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/20 text-[#0F766E] dark:text-[#5EEAD4] font-semibold'
                  : 'border-[#E2E8F0] dark:border-[#272D38] bg-white dark:bg-[#191D25] text-[#475569] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#3A4354]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>

    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() =>
          onPatch({
            isPlaying: !value.isPlaying,
            animation: value.animation === 'none' ? 'idle' : value.animation,
          })
        }
        aria-pressed={value.isPlaying}
        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold rounded-lg border transition-colors ${
          value.isPlaying
            ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/20 text-[#0F766E] dark:text-[#5EEAD4]'
            : 'border-[#E2E8F0] dark:border-[#2C323F] text-[#181A1F] dark:text-[#F1F3F5] hover:bg-[#F4F5F7] dark:hover:bg-[#1E222A]'
        }`}
      >
        {value.isPlaying ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}
        <span>{value.isPlaying ? 'Pausar loop' : 'Reproduzir loop'}</span>
      </button>
    </div>

    <SliderField
      label="Velocidade animação"
      value={value.animationSpeed}
      min={0.25}
      max={2.5}
      defaultValue={1}
      unit="x"
      onChange={(animationSpeed) => onPatch({ animationSpeed })}
    />
    <SwitchField
      label="Exibir esqueleto (Rig)"
      checked={value.showSkeleton}
      onChange={(showSkeleton) => onPatch({ showSkeleton })}
    />

    <SwitchField label="Exibir malha-base" checked={value.showBaseMesh} onChange={(showBaseMesh) => onPatch({ showBaseMesh })} />
    <SwitchField label="Evitar interseção dos membros" checked={value.preventIntersections} onChange={(preventIntersections) => onPatch({ preventIntersections })} />
    <SliderField label="Fechar mão esquerda" value={value.gripLeft} min={0} max={1} defaultValue={0} onChange={(gripLeft) => onPatch({ gripLeft })} />
    <SliderField label="Fechar mão direita" value={value.gripRight} min={0} max={1} defaultValue={0} onChange={(gripRight) => onPatch({ gripRight })} />

    <div className="pt-2 border-t border-[#ECEEF2] dark:border-[#222730] space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#64748B]">Controle de articulações</span>
        <button
          type="button"
          onClick={() =>
            onPatch({
              pose: 'custom',
              customJoints: structuredClone(DEFAULT_CUSTOM_JOINTS),
            })
          }
          className="text-[10.5px] font-medium text-[#0F766E] dark:text-[#5EEAD4] hover:underline"
        >
          Resetar juntas
        </button>
      </div>
      {JOINT_CONTROLS.map(({ joint, axis, label, min, max }) => (
        <SliderField
          key={`${joint}-${axis}`}
          label={label}
          value={value.customJoints[joint][axis]}
          min={min}
          max={max}
          step={1}
          unit="°"
          onChange={(nextValue) => onPatchJoint(joint, axis, nextValue)}
        />
      ))}
    </div>
  </div>
);
