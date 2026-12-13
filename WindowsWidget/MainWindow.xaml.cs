using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Threading;

namespace RemindMeDesktopWidget;

public partial class MainWindow : Window
{
    private readonly ObservableCollection<WidgetTodo> _todos = [];
    private readonly DispatcherTimer _refreshTimer = new()
    {
        Interval = TimeSpan.FromMinutes(5)
    };
    private bool _refreshInProgress;

    public MainWindow()
    {
        InitializeComponent();
        TodoList.ItemsSource = _todos;
        _refreshTimer.Tick += async (_, _) => await RefreshTodosAsync();
    }

    private async void Window_Loaded(object sender, RoutedEventArgs e)
    {
        Left = SystemParameters.WorkArea.Right - Width - 24;
        Top = SystemParameters.WorkArea.Bottom - Height - 24;

        try
        {
            var credentials = WidgetSettings.Load();
            if (credentials is null)
            {
                ShowLogin("Sign in to keep your to-dos on the desktop.");
            }
            else
            {
                BaseUrlInput.Text = credentials.BaseUrl;
                await RefreshTodosAsync();
            }
        }
        catch (Exception error)
        {
            ShowLogin(error.Message);
        }

        _refreshTimer.Start();
    }

    private void Window_Closed(object? sender, EventArgs e) => _refreshTimer.Stop();

    private async void SignIn_Click(object sender, RoutedEventArgs e)
    {
        SignInButton.IsEnabled = false;
        try
        {
            var baseUrl = WidgetApi.NormalizeBaseUrl(BaseUrlInput.Text);
            var token = await WidgetApi.LoginAsync(
                baseUrl,
                UsernameInput.Text.Trim(),
                PasswordInput.Password
            );
            WidgetSettings.Save(new WidgetCredentials(baseUrl, token));
            PasswordInput.Clear();
            await RefreshTodosAsync();
        }
        catch (Exception error)
        {
            StatusText.Text = error.Message;
        }
        finally
        {
            SignInButton.IsEnabled = true;
        }
    }

    private async void Refresh_Click(object sender, RoutedEventArgs e) =>
        await RefreshTodosAsync();

    private void SignOut_Click(object sender, RoutedEventArgs e)
    {
        WidgetSettings.Clear();
        _todos.Clear();
        ShowLogin("Signed out of the desktop widget.");
    }

    private void Close_Click(object sender, RoutedEventArgs e) => Close();

    private void Header_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (e.LeftButton == MouseButtonState.Pressed)
        {
            DragMove();
        }
    }

    private async Task RefreshTodosAsync()
    {
        if (_refreshInProgress)
        {
            return;
        }
        _refreshInProgress = true;
        try
        {
            var credentials = WidgetSettings.Load();
            if (credentials is null)
            {
                ShowLogin("Sign in to keep your to-dos on the desktop.");
                return;
            }

            var todos = await WidgetApi.GetTodosAsync(credentials);
            _todos.Clear();
            foreach (var todo in todos)
            {
                _todos.Add(todo);
            }

            LoginPanel.Visibility = Visibility.Collapsed;
            TodoPanel.Visibility = Visibility.Visible;
            EmptyText.Visibility = _todos.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            EmptyText.Text = _todos.Count == 0 ? "You're all caught up." : "";
            StatusText.Text = $"Updated {DateTime.Now:t} · {_todos.Count} shown";
        }
        catch (WidgetUnauthorizedException)
        {
            WidgetSettings.Clear();
            ShowLogin("Your sign-in expired. Sign in again to refresh your to-dos.");
        }
        catch (Exception)
        {
            StatusText.Text = "Couldn't refresh. Check your connection and try again.";
        }
        finally
        {
            _refreshInProgress = false;
        }
    }

    private void ShowLogin(string message)
    {
        LoginPanel.Visibility = Visibility.Visible;
        TodoPanel.Visibility = Visibility.Collapsed;
        StatusText.Text = message;
    }
}
