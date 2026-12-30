import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Board3dOverlayComponent } from './board3d-overlay.component';
import { GameService } from '../../services/game.service';

describe('Board3dOverlayComponent', () => {
  let component: Board3dOverlayComponent;
  let fixture: ComponentFixture<Board3dOverlayComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Board3dOverlayComponent],
      providers: [GameService],
    }).compileComponents();

    fixture = TestBed.createComponent(Board3dOverlayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
