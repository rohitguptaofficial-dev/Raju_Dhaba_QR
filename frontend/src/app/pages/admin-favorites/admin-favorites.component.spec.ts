import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminFavoritesComponent } from './admin-favorites.component';
import { FavoriteService } from '../../services/favorite.service';
import { FavoriteSummaryResponse } from '../../models/favorite.model';

describe('AdminFavoritesComponent', () => {
  let fixture: ComponentFixture<AdminFavoritesComponent>;
  let component: AdminFavoritesComponent;
  let favoriteService: jasmine.SpyObj<FavoriteService>;

  const response: FavoriteSummaryResponse = {
    totalFavorites: 5,
    items: [
      {
        menuItem: '111111111111111111111111',
        name: 'Butter Chicken',
        category: 'Mains',
        price: 200,
        image: '/butter-chicken.png',
        favoriteCount: 3,
        latestAt: '2026-12-18T10:00:00.000Z'
      },
      {
        menuItem: '222222222222222222222222',
        name: 'Dal Makhani',
        category: 'Mains',
        price: 120,
        image: null,
        favoriteCount: 2,
        latestAt: '2026-12-17T10:00:00.000Z'
      }
    ]
  };

  beforeEach(async () => {
    favoriteService = jasmine.createSpyObj<FavoriteService>('FavoriteService', ['getFavoriteSummary']);
    favoriteService.getFavoriteSummary.and.returnValue(of(response));

    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, AdminFavoritesComponent],
      providers: [provideRouter([]), { provide: FavoriteService, useValue: favoriteService }]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminFavoritesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders dish-wise favorite counts and summary cards', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Favorites & Popular Items');
    expect(element.textContent).toContain('Total Saves');
    expect(element.querySelectorAll('.ranking-row').length).toBe(2);
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
    expect(element.textContent).toContain('Butter Chicken');
    expect(component.maxCount()).toBe(3);
    expect(component.share(response.items[0])).toBe(60);
  });

  it('filters favorite dishes by name or category', () => {
    component.searchTerm = 'Dal';
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.ranking-row').length).toBe(1);
    expect(element.querySelector('.ranking-list')?.textContent).toContain('Dal Makhani');
    expect(element.querySelector('.ranking-list')?.textContent).not.toContain('Butter Chicken');
    expect(element.querySelector('tbody')?.textContent).not.toContain('Butter Chicken');
  });

  it('reloads the summary when refresh is clicked', () => {
    favoriteService.getFavoriteSummary.calls.reset();
    const button = (fixture.nativeElement as HTMLElement).querySelector('.refresh-btn') as HTMLButtonElement;
    button.click();

    expect(favoriteService.getFavoriteSummary).toHaveBeenCalledTimes(1);
    expect(component.loading).toBe(false);
  });
});
