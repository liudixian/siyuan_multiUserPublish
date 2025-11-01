// SiYuan - Refactor your thinking
// Copyright (c) 2020-present, b3log.org
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package proxy

import (
	"fmt"
	"net"
	"net/http"
	"net/http/httputil"
	"strings"
	"io"
	"regexp"

	"github.com/siyuan-note/logging"
	"github.com/siyuan-note/siyuan/kernel/model"
	"github.com/siyuan-note/siyuan/kernel/util"
)

type PublishServiceTransport struct{}

var (
	Host = "0.0.0.0"
	Port = "0"

	listener  net.Listener
	transport = PublishServiceTransport{}
	proxy     = &httputil.ReverseProxy{
		Rewrite:   rewrite,
		Transport: transport,
	}
)

func InitPublishService() (uint16, error) {
	model.InitAccounts()

	if listener != nil {
		if !model.Conf.Publish.Enable {
			// 关闭发布服务
			closePublishListener()
			return 0, nil
		}

		if port, err := util.ParsePort(Port); err != nil {
			return 0, err
		} else if port != model.Conf.Publish.Port {
			// 关闭原端口的发布服务
			if err = closePublishListener(); err != nil {
				return 0, err
			}

			// 重新启动新端口的发布服务
			initPublishService()
		}
	} else {
		if !model.Conf.Publish.Enable {
			return 0, nil
		}

		// 启动新端口的发布服务
		initPublishService()
	}
	return util.ParsePort(Port)
}

func initPublishService() (err error) {
	if err = initPublishListener(); err == nil {
		go startPublishReverseProxyService()
	}
	return
}

func initPublishListener() (err error) {
	// Start new listener
	listener, err = net.Listen("tcp", fmt.Sprintf("%s:%d", Host, model.Conf.Publish.Port))
	if err != nil {
		logging.LogErrorf("start listener failed: %s", err)
		return
	}

	_, Port, err = net.SplitHostPort(listener.Addr().String())
	if err != nil {
		logging.LogErrorf("split host and port failed: %s", err)
		return
	}
	return
}

func closePublishListener() (err error) {
	listener_ := listener
	listener = nil
	if err = listener_.Close(); err != nil {
		logging.LogErrorf("close listener %s failed: %s", listener_.Addr().String(), err)
		listener = listener_
	}
	return
}

func startPublishReverseProxyService() {
	logging.LogInfof("publish service [%s:%s] is running", Host, Port)
	// 服务进行时一直阻塞
	if err := http.Serve(listener, proxy); err != nil {
		if listener != nil {
			logging.LogErrorf("boot publish service failed: %s", err)
		}
	}
	logging.LogInfof("publish service [%s:%s] is stopped", Host, Port)
}

func rewrite(r *httputil.ProxyRequest) {
	r.SetURL(util.ServerURL)
	r.SetXForwarded()
	// r.Out.Host = r.In.Host // if desired
}

func (PublishServiceTransport) RoundTrip(request *http.Request) (response *http.Response, err error) {
	if model.Conf.Publish.Auth.Enable {
		// Session Auth
		sessionIdCookie, cookieErr := request.Cookie(model.SessionIdCookieName)
		if cookieErr == nil {
			// Check session ID
			sessionID := sessionIdCookie.Value
			if username := model.GetBasicAuthUsernameBySessionID(sessionID); username != "" {
				// Valid session
				if account := model.GetBasicAuthAccount(username); account != nil {
					// Valid account
					request.Header.Set(model.XAuthTokenKey, account.Token)
					response, err = http.DefaultTransport.RoundTrip(request)
					
					// 检查是否需要添加禁止复制功能
					if model.Conf.Publish.DisableCopy {
						// 只处理HTML内容
						contentType := response.Header.Get("Content-Type")
						logging.LogInfof("publish disableCopy: contentType=%s", contentType)
						if strings.Contains(contentType, "text/html") {
							// 读取原始响应体
							body, err := io.ReadAll(response.Body)
							if err != nil {
								logging.LogErrorf("publish disableCopy: failed to read body: %s", err)
								return response, err
							}
							response.Body.Close()
							
							logging.LogInfof("publish disableCopy: original body length=%d", len(body))
							
							// 添加禁止复制的HTML属性
							modifiedBody := injectDisableCopyAttributes(string(body))
							
							logging.LogInfof("publish disableCopy: modified body length=%d, contains style=%v, contains script=%v", 
								len(modifiedBody),
								strings.Contains(modifiedBody, "siyuan-disable-copy"),
								strings.Contains(modifiedBody, "injectDisableCopyAttributes"))
							
							// 创建新的响应体
							response.Body = io.NopCloser(strings.NewReader(modifiedBody))
							response.ContentLength = int64(len(modifiedBody))
							response.Header.Set("Content-Length", fmt.Sprintf("%d", len(modifiedBody)))
						} else {
							logging.LogInfof("publish disableCopy: skipped, not HTML content")
						}
					}
					
					return
				} else {
					// Invalid account, remove session
					model.DeleteSession(sessionID)
				}
			}
		}

		// Basic Auth
		username, password, ok := request.BasicAuth()
		account := model.GetBasicAuthAccount(username)
		if !ok ||
			account == nil ||
			account.Username == "" || // 匿名用户
			account.Password != password {

			return &http.Response{
				StatusCode: http.StatusUnauthorized,
				Status:     http.StatusText(http.StatusUnauthorized),
				Proto:      request.Proto,
				ProtoMajor: request.ProtoMajor,
				ProtoMinor: request.ProtoMinor,
				Request:    request,
				Header: http.Header{
					model.BasicAuthHeaderKey: {model.BasicAuthHeaderValue},
				},
				Body:          http.NoBody,
				Close:         false,
				ContentLength: -1,
			}, nil
		} else {
			// set session cookie
			sessionID := model.GetNewSessionID()
			cookie := &http.Cookie{
				Name:     model.SessionIdCookieName,
				Value:    sessionID,
				Path:     "/",
				HttpOnly: true,
			}
			model.AddSession(sessionID, username)

			// set JWT
			request.Header.Set(model.XAuthTokenKey, account.Token)
			response, err = http.DefaultTransport.RoundTrip(request)
			
			// 检查是否需要添加禁止复制功能
			if model.Conf.Publish.DisableCopy {
				// 只处理HTML内容
				contentType := response.Header.Get("Content-Type")
				logging.LogInfof("publish disableCopy: contentType=%s", contentType)
				if strings.Contains(contentType, "text/html") {
					// 读取原始响应体
					body, err := io.ReadAll(response.Body)
					if err != nil {
						logging.LogErrorf("publish disableCopy: failed to read body: %s", err)
						return response, err
					}
					response.Body.Close()
					
					logging.LogInfof("publish disableCopy: original body length=%d", len(body))
					
					// 添加禁止复制的HTML属性
					modifiedBody := injectDisableCopyAttributes(string(body))
					
					logging.LogInfof("publish disableCopy: modified body length=%d, contains style=%v, contains script=%v", 
						len(modifiedBody),
						strings.Contains(modifiedBody, "siyuan-disable-copy"),
						strings.Contains(modifiedBody, "getSelection"))
					
					// 创建新的响应体
					response.Body = io.NopCloser(strings.NewReader(modifiedBody))
					response.ContentLength = int64(len(modifiedBody))
					response.Header.Set("Content-Length", fmt.Sprintf("%d", len(modifiedBody)))
				} else {
					logging.LogInfof("publish disableCopy: skipped, not HTML content")
				}
			}

			response.Header.Add("Set-Cookie", cookie.String())
			return
		}
	} else {
		request.Header.Set(model.XAuthTokenKey, model.GetBasicAuthAccount("").Token)
		response, err = http.DefaultTransport.RoundTrip(request)
		
		// 检查是否需要添加禁止复制功能
		if model.Conf.Publish.DisableCopy {
			// 只处理HTML内容
			contentType := response.Header.Get("Content-Type")
			logging.LogInfof("publish disableCopy: contentType=%s", contentType)
			if strings.Contains(contentType, "text/html") {
				// 读取原始响应体
				body, err := io.ReadAll(response.Body)
				if err != nil {
					logging.LogErrorf("publish disableCopy: failed to read body: %s", err)
					return response, err
				}
				response.Body.Close()
				
				logging.LogInfof("publish disableCopy: original body length=%d", len(body))
				
				// 添加禁止复制的HTML属性
				modifiedBody := injectDisableCopyAttributes(string(body))
				
				logging.LogInfof("publish disableCopy: modified body length=%d, contains style=%v, contains script=%v", 
					len(modifiedBody),
					strings.Contains(modifiedBody, "siyuan-disable-copy"),
					strings.Contains(modifiedBody, "getSelection"))
				
				// 创建新的响应体
				response.Body = io.NopCloser(strings.NewReader(modifiedBody))
				response.ContentLength = int64(len(modifiedBody))
				response.Header.Set("Content-Length", fmt.Sprintf("%d", len(modifiedBody)))
			} else {
				logging.LogInfof("publish disableCopy: skipped, not HTML content")
			}
		}
		
		return
	}
}

// injectDisableCopyAttributes 在HTML中注入增强的禁止复制功能
// 包括CSS样式、JavaScript拦截代码和HTML属性
func injectDisableCopyAttributes(html string) string {
	logging.LogInfof("injectDisableCopyAttributes: processing HTML, original length=%d", len(html))
	// 1. 注入CSS样式到<head>标签中
	cssStyle := `<style id="siyuan-disable-copy">
/* 禁用文本选择 */
* {
	-webkit-user-select: none !important;
	-moz-user-select: none !important;
	-ms-user-select: none !important;
	user-select: none !important;
	-webkit-touch-callout: none !important;
	-khtml-user-select: none !important;
}

/* 禁用文本高亮 */
::selection {
	background: transparent !important;
}
::-moz-selection {
	background: transparent !important;
}

/* 禁用拖拽 */
img, a {
	-webkit-user-drag: none !important;
	-khtml-user-drag: none !important;
	-moz-user-drag: none !important;
	-o-user-drag: none !important;
	user-drag: none !important;
}
</style>`
	
	// 在</head>之前注入CSS
	hasHead := strings.Contains(html, "</head>")
	if hasHead {
		html = strings.Replace(html, "</head>", cssStyle+"</head>", 1)
		logging.LogInfof("injectDisableCopyAttributes: CSS injected into head")
	} else {
		logging.LogWarnf("injectDisableCopyAttributes: no </head> tag found, CSS not injected")
	}
	
	// 2. 准备JavaScript保护代码（将注入到<body>标签之后）
	jsCode := `<script>
(function() {
	'use strict';
	
	// 禁用复制、剪切、粘贴事件
	document.addEventListener('copy', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	document.addEventListener('cut', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	document.addEventListener('paste', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	// 拦截键盘快捷键
	document.addEventListener('keydown', function(e) {
		// Ctrl+C, Ctrl+X, Ctrl+A, Ctrl+S, Ctrl+P
		if ((e.ctrlKey || e.metaKey) && 
			(e.key === 'c' || e.key === 'C' || 
			 e.key === 'x' || e.key === 'X' ||
			 e.key === 'a' || e.key === 'A' ||
			 e.key === 's' || e.key === 'S' ||
			 e.key === 'p' || e.key === 'P')) {
			e.preventDefault();
			e.stopPropagation();
			return false;
		}
		// F12 (开发者工具)
		if (e.key === 'F12') {
			e.preventDefault();
			e.stopPropagation();
			return false;
		}
		// Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+U (查看源码)
		if ((e.ctrlKey || e.metaKey) && e.shiftKey && 
			(e.key === 'I' || e.key === 'i' || e.key === 'J' || e.key === 'j')) {
			e.preventDefault();
			e.stopPropagation();
			return false;
		}
		if ((e.ctrlKey || e.metaKey) && (e.key === 'U' || e.key === 'u')) {
			e.preventDefault();
			e.stopPropagation();
			return false;
		}
	}, true);
	
	// 禁用右键菜单
	document.addEventListener('contextmenu', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	// 禁用选择开始事件
	document.addEventListener('selectstart', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	// 禁用拖拽开始事件
	document.addEventListener('dragstart', function(e) {
		e.preventDefault();
		e.stopPropagation();
		return false;
	}, true);
	
	// 尝试禁用开发者工具（增加障碍）
	(function() {
		var devtools = {
			open: false
		};
		
		setInterval(function() {
			var threshold = 160;
			if (window.outerHeight - window.innerHeight > threshold ||
				window.outerWidth - window.innerWidth > threshold) {
				if (!devtools.open) {
					devtools.open = true;
					// 可以在这里添加额外的保护措施
				}
			} else {
				devtools.open = false;
			}
		}, 500);
	})();
	
	// 重写Clipboard API
	if (navigator.clipboard) {
		var originalWriteText = navigator.clipboard.writeText;
		navigator.clipboard.writeText = function() {
			return Promise.reject(new Error('Copy is disabled'));
		};
		var originalReadText = navigator.clipboard.readText;
		navigator.clipboard.readText = function() {
			return Promise.reject(new Error('Read is disabled'));
		};
	}
	
	// 禁用document.execCommand('copy')
	var originalExecCommand = document.execCommand;
	document.execCommand = function(command) {
		if (command === 'copy' || command === 'cut') {
			return false;
		}
		return originalExecCommand.apply(document, arguments);
	};
	
	// 禁用文本选择的CSS类保护
	Object.defineProperty(window, 'getSelection', {
		writable: false,
		value: function() {
			var selection = window.getSelection();
			if (selection && selection.toString()) {
				selection.removeAllRanges();
			}
			return selection;
		}
	});
})();
</script>`
	
	// 2. 在<body>标签中添加HTML事件属性并注入JavaScript
	disableCopyAttributes := ` oncopy="return false" oncut="return false" onpaste="return false" onselectstart="return false" oncontextmenu="return false" onkeydown="if(event.ctrlKey&&(event.key=='c'||event.key=='x'||event.key=='a'||event.key=='s'||event.key=='p'||event.key=='u')) return false; if(event.key=='F12') return false;" ondragstart="return false"`
	
	bodyRegex := regexp.MustCompile(`(?i)<body([^>]*)>`)
	hasBody := bodyRegex.MatchString(html)
	if hasBody {
		// 一次性完成：添加属性并在标签后注入JavaScript
		html = bodyRegex.ReplaceAllStringFunc(html, func(match string) string {
			return match + disableCopyAttributes + jsCode
		})
		logging.LogInfof("injectDisableCopyAttributes: attributes and JavaScript injected into body")
	} else {
		logging.LogWarnf("injectDisableCopyAttributes: no <body> tag found, attributes and JS not injected")
	}
	
	logging.LogInfof("injectDisableCopyAttributes: final HTML length=%d", len(html))
	return html
}