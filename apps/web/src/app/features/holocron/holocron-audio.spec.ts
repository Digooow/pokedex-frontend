import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AudioEngineService } from '../../core/audio/audio-engine.service';
import {
  AUDIO_MUTED_STORAGE_KEY,
  AUDIO_SFX_STORAGE_KEY,
  AudioStore,
} from '../../core/stores/audio.store';
import { PrivacyConsentStore } from '../../core/stores/privacy-consent.store';
import { QualityStore } from '../../core/stores/quality.store';
import { CrySpectrogramComponent } from '../../shared/components/cry-spectrogram.component';
import { createCachedPokemonBundleFixture } from '../../testing/pokemon-bundle-fixture.spec-helper';
import { resetBrowserPreferencesState } from '../../testing/test-fixtures.spec-helper';
import { PokedexHolocronPanelComponent } from '../pokedex-device/components/visor-modes/pokedex-holocron-panel.component';
import { mapPokemonBundleToView } from '../pokedex-device/services/pokedex-view-mapper.util';
import { formatAnimationClipLabel, pickDefaultClipIndex } from './holocron-animation.util';
import {
  resolveHolocronPalette,
  resolveHolocronTextures,
  resolvePokemonGlbCandidates,
} from './holocron-palette.util';
import { HOLOCRON_SCENE_MOUNTER } from './holocron-stage.component';
import type { HolocronSceneController } from './holocron-babylon.renderer';
import { HolocronStore } from './holocron.store';

function createWebGlStageTestHarness() {
  const reducedMotion = signal(false);
  const controllerSpy: HolocronSceneController = {
    updatePokemon: vi.fn(),
    selectAnimation: vi.fn(),
    setAutoRotate: vi.fn(),
    setReducedMotion: vi.fn(),
    nudgeOrbit: vi.fn(),
    resetCamera: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  };
  const mountSpy = vi.fn(() => controllerSpy);
  const qualityStub = {
    tier: signal<'ultra'>('ultra'),
    profile: signal({
      tier: 'ultra' as const,
      preference: 'ultra' as const,
      reducedMotion: false,
      coarsePointer: false,
      webgl2Supported: true,
      saveData: false,
      deviceMemoryGb: 8,
      hardwareConcurrency: 8,
    }),
    reducedMotion,
    downgradeAutoTier: vi.fn(),
  };
  return { reducedMotion, controllerSpy, mountSpy, qualityStub };
}

describe('Holocron 3D & Web Audio Engine', () => {
  beforeEach(async () => {
    resetBrowserPreferencesState();
    await TestBed.configureTestingModule({
      imports: [PokedexHolocronPanelComponent, CrySpectrogramComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => {
    resetBrowserPreferencesState();
  });

  it('registers AudioStore keys in PrivacyConsentStore and purges them on essential-only choice', () => {
    const privacy = TestBed.inject(PrivacyConsentStore);
    const audio = TestBed.inject(AudioStore);
    audio.setMuted(true);
    audio.setSfxEnabled(false);

    expect(window.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY)).toBe('true');
    expect(window.localStorage.getItem(AUDIO_SFX_STORAGE_KEY)).toBe('false');

    privacy.acceptEssentialOnly();
    expect(window.localStorage.getItem(AUDIO_MUTED_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(AUDIO_SFX_STORAGE_KEY)).toBeNull();
  });

  it('blocks cry playback when muted, generates deterministic spectrogram levels, and renders CrySpectrogramComponent', () => {
    const audioStore = TestBed.inject(AudioStore);
    const engine = TestBed.inject(AudioEngineService);
    const quality = TestBed.inject(QualityStore);
    quality.setPreference('lite');

    audioStore.setMuted(true);
    engine.playCry(
      'latest',
      'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/25.ogg',
    );
    expect(audioStore.activeCryKind()).toBeNull();
    expect(audioStore.cryError()).toContain('silenciado');

    audioStore.setMuted(false);
    audioStore.setCryPlaybackState('latest', null);
    const activeLevels = engine.readFrequencyLevels(10, 420);
    expect(activeLevels).toHaveLength(10);
    expect(activeLevels.every((v) => v >= 0.14 && v <= 1)).toBe(true);
    expect(engine.readEnergyLevel(420)).toBeGreaterThan(0);

    const specFixture = TestBed.createComponent(CrySpectrogramComponent);
    specFixture.componentRef.setInput('active', true);
    specFixture.detectChanges();
    expect((specFixture.nativeElement as HTMLElement).textContent).toContain('Espectro ativo');
    engine.stopCry();
  });

  it('resolves elemental palettes, dual-face textures, renders 2D fallback in LITE mode, toggles shiny, and emits evolution click', () => {
    const electricPalette = resolveHolocronPalette(['Electric']);
    const dualPalette = resolveHolocronPalette(['Fire', 'Flying']);
    expect(electricPalette.primary).toBe(0xfacc15);
    expect(dualPalette.secondary).toBe(0x93c5fd);

    const quality = TestBed.inject(QualityStore);
    quality.setPreference('lite');

    const holocron = TestBed.inject(HolocronStore);
    const pikachuView = mapPokemonBundleToView(
      createCachedPokemonBundleFixture({ id: 25, name: 'pikachu', typeName: 'electric' }).bundle,
    );
    const textures = resolveHolocronTextures(pikachuView, false);
    expect(textures.frontUrl).toContain('/25.png');

    holocron.openWithPokemon(pikachuView);

    const fixture = TestBed.createComponent(PokedexHolocronPanelComponent);
    const selectedEvo: string[] = [];
    fixture.componentInstance.selectSpecies.subscribe((s) => selectedEvo.push(s));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.holocron-stage__mode')?.textContent).toContain('Modo 2D · LITE');
    expect(host.querySelector('.holocron-embed__title')?.textContent).toContain('Pikachu');

    const shinyBtn = Array.from(host.querySelectorAll('.holocron-ctrl-btn')).find((b) =>
      b.textContent?.includes('Shiny'),
    ) as HTMLButtonElement;
    shinyBtn.click();
    fixture.detectChanges();
    expect(holocron.shiny()).toBe(true);
    expect((host.querySelector('.holocron-stage__sprite') as HTMLImageElement).src).toContain(
      '/shiny/',
    );

    const evoButtons = host.querySelectorAll(
      '.holocron-embed__evo-row .holocron-embed__btn',
    ) as NodeListOf<HTMLButtonElement>;
    evoButtons[1]?.click();
    expect(selectedEvo).toEqual(['raichu']);
  });

  it('degrades gracefully to 2D fallback when webglcontextlost is signaled', () => {
    const quality = TestBed.inject(QualityStore);
    quality.setPreference('balanced');
    const holocron = TestBed.inject(HolocronStore);
    const pikachuView = mapPokemonBundleToView(
      createCachedPokemonBundleFixture({ id: 25, name: 'pikachu', typeName: 'electric' }).bundle,
    );
    holocron.openWithPokemon(pikachuView);
    holocron.markWebGlLost();

    const fixture = TestBed.createComponent(PokedexHolocronPanelComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.holocron-stage__mode')?.textContent).toContain(
      'Modo 2D · Fallback',
    );
    expect(host.querySelector('.holocron-stage__sprite')).not.toBeNull();
  });

  it('resolves GLB CDN candidates with shiny fallback and formats/picks animation clips', () => {
    expect(resolvePokemonGlbCandidates(25, false)).toEqual([
      'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/regular/25.glb',
    ]);
    expect(resolvePokemonGlbCandidates(25, true)).toEqual([
      'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/shiny/25.glb',
      'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/regular/25.glb',
    ]);
    expect(resolvePokemonGlbCandidates(10033, false)).toEqual([]);

    expect(formatAnimationClipLabel('model_skeleton|001aidle', 0)).toBe('Idle');
    expect(formatAnimationClipLabel('model_skeleton|001fight_b', 1)).toBe('Fight B');
    expect(formatAnimationClipLabel('Impactrueno', 0)).toBe('Impactrueno');
    expect(formatAnimationClipLabel('', 2)).toBe('Animação 3');

    const clips = [
      { name: 'model_skeleton|001fight_b' },
      { name: 'model_skeleton|001aidle' },
    ] as unknown as Parameters<typeof pickDefaultClipIndex>[0];
    expect(pickDefaultClipIndex(clips)).toBe(1);
    expect(
      pickDefaultClipIndex([
        { name: 'model_skeleton|001fight_b' },
        { name: 'model_skeleton|001attack' },
      ] as unknown as Parameters<typeof pickDefaultClipIndex>[0]),
    ).toBe(0);
    expect(pickDefaultClipIndex([])).toBe(-1);
  });

  it('propagates Pausar Giro / Auto-Giro, Shiny, and reducedMotion to the Babylon.js controller after async mount', async () => {
    const { reducedMotion, controllerSpy, mountSpy, qualityStub } = createWebGlStageTestHarness();
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PokedexHolocronPanelComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: QualityStore, useValue: qualityStub },
        { provide: HOLOCRON_SCENE_MOUNTER, useValue: () => Promise.resolve(mountSpy) },
      ],
    }).compileComponents();

    const holocron = TestBed.inject(HolocronStore);
    holocron.openWithPokemon(
      mapPokemonBundleToView(
        createCachedPokemonBundleFixture({ id: 25, name: 'pikachu', typeName: 'electric' }).bundle,
      ),
    );
    const fixture = TestBed.createComponent(PokedexHolocronPanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mountSpy).toHaveBeenCalledTimes(1);
    expect(mountSpy).toHaveBeenCalledWith(expect.objectContaining({ autoRotate: true }));

    const host = fixture.nativeElement as HTMLElement;
    const findControl = (label: string) =>
      Array.from(host.querySelectorAll('.holocron-ctrl-btn')).find((b) =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement;

    const spinBtn = findControl('Pausar Giro');
    spinBtn.click();
    fixture.detectChanges();
    expect(holocron.autoRotate()).toBe(false);
    expect(spinBtn.textContent?.trim()).toBe('Auto-Giro');
    expect(spinBtn.getAttribute('aria-pressed')).toBe('false');
    expect(controllerSpy.setAutoRotate).toHaveBeenCalledWith(false);

    spinBtn.click();
    fixture.detectChanges();
    expect(holocron.autoRotate()).toBe(true);
    expect(spinBtn.textContent?.trim()).toBe('Pausar Giro');
    expect(controllerSpy.setAutoRotate).toHaveBeenCalledWith(true);

    findControl('Shiny').click();
    fixture.detectChanges();
    expect(controllerSpy.updatePokemon).toHaveBeenCalledWith(
      expect.objectContaining({ frontUrl: expect.stringContaining('/shiny/') }),
      expect.arrayContaining([expect.stringContaining('/shiny/')]),
      ['Electric'],
    );

    reducedMotion.set(true);
    fixture.detectChanges();
    expect(controllerSpy.setReducedMotion).toHaveBeenCalledWith(true);
  });
});
