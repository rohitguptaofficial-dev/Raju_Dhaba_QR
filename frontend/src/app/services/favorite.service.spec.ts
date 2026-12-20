import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FavoriteService } from './favorite.service';

describe('FavoriteService', () => {
  let service: FavoriteService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(FavoriteService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads customer favorites by phone', () => {
    service.getFavorites('9876543210').subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/favorites'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('phone')).toBe('9876543210');
    request.flush([]);
  });

  it('adds and removes favorites by menu item', () => {
    service.addFavorite('9876543210', '507f1f77bcf86cd799439011').subscribe();
    const add = httpMock.expectOne((req) => req.url.endsWith('/api/favorites'));
    expect(add.request.method).toBe('POST');
    expect(add.request.body).toEqual({ phone: '9876543210', menuItem: '507f1f77bcf86cd799439011' });
    add.flush({ menuItem: '507f1f77bcf86cd799439011' });

    service.removeFavorite('9876543210', '507f1f77bcf86cd799439011').subscribe();
    const remove = httpMock.expectOne((req) =>
      req.url.endsWith('/api/favorites/507f1f77bcf86cd799439011') && req.method === 'DELETE'
    );
    expect(remove.request.params.get('phone')).toBe('9876543210');
    remove.flush({ success: true });
  });

  it('fetches admin dish-wise favorite counts', () => {
    service.getFavoriteSummary().subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/admin/favorites'));
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ items: [], totalFavorites: 0 });
  });
});
