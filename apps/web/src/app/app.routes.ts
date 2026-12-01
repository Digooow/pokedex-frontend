import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';

const loadPokedexDevice = () =>
  import('./features/pokedex-device/pokedex-device.component').then(
    (m) => m.PokedexDevicePageComponent,
  );

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'PokéVerse OS — Iniciar',
    loadComponent: () =>
      import('./features/title-screen/title-screen.component').then((m) => m.TitleScreenComponent),
  },
  {
    path: 'inicio',
    title: 'Início — PokéVerse OS',
    loadComponent: () =>
      import('./features/home-hub/home-hub.component').then((m) => m.HomeHubComponent),
  },
  {
    path: 'pokedex',
    title: 'Pokédex 3D — PokéVerse OS',
    data: { initialCoverOpen: false },
    loadComponent: loadPokedexDevice,
  },
  {
    path: 'museu',
    redirectTo: (activatedRoute) => {
      const regiao = activatedRoute.queryParams['regiao'];
      return inject(Router).createUrlTree(['/pokedex'], {
        queryParams: {
          mode: 'enciclopedia',
          cat: 'region',
          ...(typeof regiao === 'string' && regiao.trim() ? { item: regiao.trim() } : {}),
        },
      });
    },
  },
  {
    path: 'enciclopedia',
    redirectTo: (activatedRoute) =>
      inject(Router).createUrlTree(['/pokedex'], {
        queryParams: {
          mode: 'enciclopedia',
          ...activatedRoute.queryParams,
        },
      }),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
